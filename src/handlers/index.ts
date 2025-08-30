import http from 'http';
import https from 'https';
import pino from 'pino';
import { lambdaRequestTracker, LambdaContext } from 'pino-lambda';
import { APIGatewayEvent, APIGatewayProxyEvent, SQSEvent, Context } from 'aws-lambda';
import * as AWSXRay from 'aws-xray-sdk-core';
import { Telemetry, Logger as NebulaLogger, wrapLambdaHandler, flushLogsBeforeExit } from '../sdk/index';
import { sayHello } from './hello';
import { analyzeLogs } from './analyzer';
import { connectHandler, disconnectHandler } from './websocket';
import { searchInOpenSearch } from './search';
import { messageHandler } from './chat';

const withRequest = lambdaRequestTracker();
let logger: pino.Logger;

export const RegionCode = process.env.AWS_REGION_CODE ?? 'us-west-2';

function initializeLogger(event: APIGatewayProxyEvent | SQSEvent, context: LambdaContext): void {
  const { requestContext } = event as APIGatewayProxyEvent;
  const { Records: eventRecords } = event as SQSEvent | { Records: [] };

  const eventSourceARN = eventRecords ? eventRecords[0]?.eventSourceARN : '';
  const source = eventSourceARN && eventSourceARN.includes(':') ? eventSourceARN.split(':')[2] : '';

  if (process.env.ENABLE_XRAY_TRACING === 'true') {
    AWSXRay.captureHTTPsGlobal(http);
    AWSXRay.captureHTTPsGlobal(https);
    AWSXRay.capturePromise();
  }

  logger = pino({
    level: process.env.LOG_LEVEL ?? 'info',
    mixin() {
      return {
        aws_lambda_function_name: context.functionName ?? '',
        path: requestContext?.path,
        resource_path: requestContext?.resourcePath,
        source: requestContext?.domainName ?? source,
        user_agent: requestContext?.identity?.userAgent,
      };
    },
    base: undefined,
  });

  (['info', 'warn', 'error', 'debug'] as const).forEach((level) => {
    const original = logger[level].bind(logger);

    logger[level] = ((msg: string, meta?: any) => {
      const metaObj = typeof meta === 'object' && meta !== null ? { ...meta } : { message: meta };
      if (msg) {
        metaObj.msg = msg;
      }

      // Log to pino
      original(metaObj);

      // Forward to Nebula Logger
      const nebulaMsg = msg || metaObj.message || JSON.stringify(metaObj);
      NebulaLogger[level](nebulaMsg, metaObj);
    }) as (typeof logger)[typeof level]; // Maintain logger type
  });

  withRequest(event, context);
}

export const helloHandler = wrapLambdaHandler(async (event: APIGatewayEvent, context: Context) => {
  const telemetry = Telemetry.capture();
  try {
    initializeLogger(event, context);
    logger.info('Lambda invoked', { telemetry });
    const response = await sayHello(event, logger);
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*', // Allow all origins
        'Access-Control-Allow-Headers': 'Content-Type,Authorization', // Allow necessary headers
        'Access-Control-Allow-Methods': 'OPTIONS,POST,GET', // Allow necessary methods
      },
      body: JSON.stringify(response),
    };
  } catch (error: any) {
    logger.error('Error processing event', { error });
    return {
      statusCode: 422,
      headers: {
        'Access-Control-Allow-Origin': '*', // Allow all origins
        'Access-Control-Allow-Headers': 'Content-Type,Authorization', // Allow necessary headers
        'Access-Control-Allow-Methods': 'OPTIONS,POST,GET', // Allow necessary methods
      },
      body: JSON.stringify({ message: error.message || String(error) }),
    };
  } finally {
    // Explicitly flush logs before the Lambda function exits
    await flushLogsBeforeExit();
  }
});

export const analyzeHandler = async (event: SQSEvent) => {
  try {
    console.log(event);
    // Process each SQS message
    for (const record of event.Records) {
      // Parse the message body (SQS messages are strings, so we need to parse them)
      const messageBody = JSON.parse(record.body ?? {});

      // Extract logs from the message body
      const logs = messageBody?.detail?.logs ?? [];

      if (logs.length === 0) {
        console.warn('No logs found in the message body:', messageBody);
        continue;
      }

      // Analyze the logs
      const analysis = await analyzeLogs(logs);
      console.log('🧠 AI Analysis:', analysis);

      // TODO: Send this to S3, SNS, or log store
    }
  } catch (error) {
    console.error('Error analyzing logs:', error);
  }
};

export const loginHandler = async (event: APIGatewayEvent, context: Context) => {
  const telemetry = Telemetry.capture();
  try {
    initializeLogger(event, context);
    logger.info('Lambda invoked', { telemetry });
    const allowedEmails = ['bmathapati@diligent.com', 'rvankadara@diligent.com', 'sasarkar@diligent.com'];
    const requestBody = JSON.parse(event.body || '{}');
    const loggedInUser = requestBody.emailId;
    const isAllowed = allowedEmails.includes(loggedInUser);
    return {
      statusCode: isAllowed ? 200 : 403,
      headers: {
        'Access-Control-Allow-Origin': '*', // Allow all origins
        'Access-Control-Allow-Headers': 'Content-Type,Authorization', // Allow necessary headers
        'Access-Control-Allow-Methods': 'OPTIONS,POST,GET', // Allow necessary methods
      },
      body: JSON.stringify({ isAvailable: isAllowed }),
    };
  } catch (error: any) {
    logger.error('Error processing event', { error });
    return {
      statusCode: 422,
      headers: {
        'Access-Control-Allow-Origin': '*', // Allow all origins
        'Access-Control-Allow-Headers': 'Content-Type,Authorization', // Allow necessary headers
        'Access-Control-Allow-Methods': 'OPTIONS,POST,GET', // Allow necessary methods
      },
      body: JSON.stringify({ message: error.message || String(error) }),
    };
  } finally {
    // Explicitly flush logs before the Lambda function exits
    await flushLogsBeforeExit();
  }
};

export const searchHandler = wrapLambdaHandler(async (event: APIGatewayEvent, context: Context) => {
  const telemetry = Telemetry.capture();
  try {
    initializeLogger(event, context);
    logger.info('Lambda invoked', { telemetry });

    const searchQuery = event.queryStringParameters?.query;
    const searchType = event.queryStringParameters?.type || '';

    if (!searchQuery) {
      return {
        statusCode: 400,
        headers: {
          'Access-Control-Allow-Origin': '*', // Allow all origins
          'Access-Control-Allow-Headers': 'Content-Type,Authorization', // Allow necessary headers
          'Access-Control-Allow-Methods': 'OPTIONS,POST,GET', // Allow necessary methods
        },
        body: JSON.stringify({ message: 'Missing query parameter' }),
      };
    }

    const searchResult = await searchInOpenSearch(searchQuery, searchType, logger);
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*', // Allow all origins
        'Access-Control-Allow-Headers': 'Content-Type,Authorization', // Allow necessary headers
        'Access-Control-Allow-Methods': 'OPTIONS,POST,GET', // Allow necessary methods
      },
      body: JSON.stringify(searchResult),
    };
  } catch (error: any) {
    logger.error('Error processing event', { error });
    return {
      statusCode: 422,
      headers: {
        'Access-Control-Allow-Origin': '*', // Allow all origins
        'Access-Control-Allow-Headers': 'Content-Type,Authorization', // Allow necessary headers
        'Access-Control-Allow-Methods': 'OPTIONS,POST,GET', // Allow necessary methods
      },
      body: JSON.stringify({ message: error.message || String(error) }),
    };
  } finally {
    // Explicitly flush logs before the Lambda function exits
    await flushLogsBeforeExit();
  }
});

export const websocketEventProcessor = async (event: any, context: LambdaContext): Promise<any> => {
  const telemetry = Telemetry.capture();
  try {
    initializeLogger(event, context);
    logger.info('Websocket event processor initialized', { telemetry });
    const route = event.requestContext.routeKey;
    switch (route) {
      case '$connect':
        return await connectHandler(event, logger);
      case '$disconnect':
        return await disconnectHandler(event, logger);
      case '$default':
        return {
          statusCode: 422,
          body: JSON.stringify({ message: 'Wrong route selection.' }),
        };
      default:
        return {
          statusCode: 422,
          body: JSON.stringify({ message: 'Wrong route selection.' }),
        };
    }
  } catch (error: any) {
    logger.error('Error processing event', { error });
    return {
      statusCode: error.statusCode ?? 422,
      body: JSON.stringify({ message: error.message }),
    };
  } finally {
    // Explicitly flush logs before the Lambda function exits
    await flushLogsBeforeExit();
  }
};

export const messageProcessor = wrapLambdaHandler(async (event: any, context: LambdaContext): Promise<any> => {
  const telemetry = Telemetry.capture();
  try {
    initializeLogger(event, context);
    logger.info('Websocket message processor initialized', { telemetry });
    const route = event.requestContext.routeKey;
    switch (route) {
      case 'onMessage': // Use this for sending message to the bedrock for communication via websocket
        console.log('Message received:', event);
        return await messageHandler(event, logger);
      default:
        return {
          statusCode: 422,
          body: JSON.stringify({ message: 'Wrong route selection.' }),
        };
    }
  } catch (error: any) {
    logger.error('Error processing event', { error });
    return {
      statusCode: error.statusCode ?? 422,
      body: JSON.stringify({ message: error.message }),
    };
  } finally {
    // Explicitly flush logs before the Lambda function exits
    await flushLogsBeforeExit();
  }
});
