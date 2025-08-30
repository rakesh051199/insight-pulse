import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as lambdaEventSources from 'aws-cdk-lib/aws-lambda-event-sources';
import * as opensearch from 'aws-cdk-lib/aws-opensearchservice';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { Construct } from 'constructs';
import { NodejsFunction, NodejsFunctionProps } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import { WebSocket, WebSocketProps } from '@diligentcorp/library-cdk-websocket';
import { WebSocketLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { ApiGateway } from './apigateway';

import { BedrockOpensearchConstruct } from './opensearch';

export class AppStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const region = 'us-west-2';
    const serviceName = 'insightpulse-service';
    const websocketApiName = `${serviceName}-ws`;

    const domainName = 'diligentoneplatform-dev.com';
    const subdomainName = 'insightpulse-api';
    const wsSubdomainName = 'insightpulse-ws';

    const helloLambdaName = 'InsightPulseHelloLambda';
    const analyzerLambdaName = 'InsightPulseAnalyzerLambda';
    const loginLambdaName = 'InsightPulseLoginLambda';
    const searchLambdaName = 'InsightPulseSearchLambda';
    const webSocketLambdaName = 'WebSocketEventProcessor';
    const messageProcessorLambdaName = 'MessageProcessorLambda';

    const envVariables = {
      AWS_REGION_CODE: region,
      SERVICE_NAME: serviceName,
    };

    // Define Node.js Lambda function properties
    const nodejsProps: NodejsFunctionProps = {
      functionName: helloLambdaName,
      runtime: lambda.Runtime.NODEJS_18_X,
      memorySize: 512,
      handler: 'index.helloHandler',
      allowPublicSubnet: true,
      environment: {
        ...envVariables,
        NODE_OPTIONS: '--enable-source-maps',
      },
      timeout: Duration.minutes(15),
      tracing: lambda.Tracing.ACTIVE,
      entry: this.assetPath('src/handlers/index.ts'),
      bundling: {
        minify: true,
        sourceMap: true,
        sourcesContent: true,
        commandHooks: {
          beforeBundling(inputDir: string, outputDir: string): string[] {
            return [];
          },
          afterBundling(inputDir: string, outputDir: string): string[] {
            // Copy TypeScript source files to the output directory
            return [`cp -r ${inputDir}/src ${outputDir}/src`];
          },
          beforeInstall(): string[] {
            return [];
          },
        },
      },
    };

    // Create the Node.js Lambda function
    const helloLambda = new NodejsFunction(this, helloLambdaName, nodejsProps);

    const nodejsLoginProps: NodejsFunctionProps = {
      functionName: loginLambdaName,
      runtime: lambda.Runtime.NODEJS_18_X,
      memorySize: 512,
      handler: 'index.loginHandler',
      allowPublicSubnet: true,
      environment: {
        ...envVariables,
      },
      timeout: Duration.minutes(15),
      tracing: lambda.Tracing.ACTIVE,
      entry: this.assetPath('src/handlers/index.ts'),
    };

    // Create the Node.js Lambda function
    const loginLambda = new NodejsFunction(this, loginLambdaName, nodejsLoginProps);

    const nodejsSearchProps: NodejsFunctionProps = {
      functionName: searchLambdaName,
      runtime: lambda.Runtime.NODEJS_18_X,
      memorySize: 512,
      handler: 'index.searchHandler',
      allowPublicSubnet: true,
      environment: {
        ...envVariables,
      },
      timeout: Duration.minutes(15),
      tracing: lambda.Tracing.ACTIVE,
      entry: this.assetPath('src/handlers/index.ts'),
    };

    // Create the Node.js Lambda function
    const searchLambda = new NodejsFunction(this, searchLambdaName, nodejsSearchProps);

    const insightPulseService = new ApiGateway(this, 'InsightPulseRestApi', {
      serviceName,
      region,
      domainName,
      subdomainName,
      description: 'InsightPulse monitors services silently in the background.',
    });
    const helloResource = insightPulseService.restApi.root.resourceForPath('/hello');
    helloResource.addMethod('GET', new apigateway.LambdaIntegration(helloLambda));
    this.addCorsOptions(helloResource);

    const loginResource = insightPulseService.restApi.root.resourceForPath('/login');
    loginResource.addMethod('POST', new apigateway.LambdaIntegration(loginLambda));
    this.addCorsOptions(loginResource);

    const searchResource = insightPulseService.restApi.root.resourceForPath('/search');
    searchResource.addMethod('POST', new apigateway.LambdaIntegration(searchLambda));
    this.addCorsOptions(searchResource);

    // Output the API endpoint for the stage
    new cdk.CfnOutput(this, 'API Endpoint', {
      value: insightPulseService.restApi.urlForPath(), // Include the stage in the URL
    });

    // Create the Lambda function for analyzing EventBridge data
    const analyzerLambda = new NodejsFunction(this, analyzerLambdaName, {
      functionName: analyzerLambdaName,
      runtime: lambda.Runtime.NODEJS_18_X,
      memorySize: 512,
      handler: 'index.analyzeHandler',
      environment: {
        ...envVariables,
      },
      timeout: Duration.minutes(5),
      tracing: lambda.Tracing.ACTIVE,
      entry: this.assetPath('src/handlers/index.ts'),
      bundling: {
        minify: true,
        sourceMap: true,
        sourcesContent: false,
      },
    });

    // Create the custom EventBridge bus
    const eventBus = new events.EventBus(this, 'CustomEventBus', {
      eventBusName: 'insightpulse',
    });

    // Grant helloLambda permission to publish events to the default EventBridge bus
    helloLambda.addToRolePolicy(
      new cdk.aws_iam.PolicyStatement({
        actions: ['events:PutEvents'], // Allow publishing events
        resources: [eventBus.eventBusArn], // Default EventBridge bus ARN
      }),
    );

    // Grant searchLambda permission to publish events to the default EventBridge bus
    searchLambda.addToRolePolicy(
      new cdk.aws_iam.PolicyStatement({
        actions: ['events:PutEvents'], // Allow publishing events
        resources: [eventBus.eventBusArn], // Default EventBridge bus ARN
      }),
    );

    // Create a Dead Letter Queue (DLQ) for the FIFO queue
    const dlq = new sqs.Queue(this, 'AnalyzerDLQ', {
      queueName: 'AnalyzerDLQ.fifo',
      fifo: true,
      contentBasedDeduplication: true, // Enable content-based deduplication
      retentionPeriod: Duration.days(14), // Retain messages for up to 14 days
    });

    // Create an SQS FIFO queue with DLQ
    const fifoQueue = new sqs.Queue(this, 'AnalyzerFifoQueue', {
      queueName: 'AnalyzerFifoQueue.fifo',
      fifo: true,
      contentBasedDeduplication: true, // Enable content-based deduplication
      retentionPeriod: Duration.days(4), // Retain messages for up to 4 days
      visibilityTimeout: Duration.seconds(310), // Set visibility timeout to 310 seconds (greater than Lambda timeout)
      deadLetterQueue: {
        queue: dlq, // Associate the DLQ
        maxReceiveCount: 3, // Number of times a message can be received before being sent to the DLQ
      },
    });

    // Create an EventBridge rule associated with the custom event bus
    const eventRule = new events.Rule(this, 'InsightPulseEventRule', {
      eventBus: eventBus, // Associate the rule with the custom event bus
      eventPattern: {
        source: ['nebula.logs'], // Match events from the source 'nebula.logs'
        detailType: ['analyze-logs'], // Match events with detail type 'analyze-logs'
      },
    });

    // Add the FIFO queue as a target for the rule
    eventRule.addTarget(
      new targets.SqsQueue(fifoQueue, {
        messageGroupId: 'nebula-pulse-group', // Specify a static MessageGroupId for the FIFO queue
      }),
    );

    // Add the SQS queue as an event source for the Lambda function
    analyzerLambda.addEventSource(
      new lambdaEventSources.SqsEventSource(fifoQueue, {
        batchSize: 1, // Process 1 message at a time
      }),
    );

    // Grant the rule permission to invoke the Lambda function
    analyzerLambda.addPermission('EventBridgeInvokePermission', {
      principal: new cdk.aws_iam.ServicePrincipal('events.amazonaws.com'),
      sourceArn: eventBus.eventBusArn, // Use the custom event bus ARN
    });

    // Attach IAM policy to allow Bedrock invocation
    analyzerLambda.addToRolePolicy(
      new cdk.aws_iam.PolicyStatement({
        actions: ['bedrock:InvokeModel'], // Allow invoking Bedrock models
        resources: ['*'], // Replace '*' with specific Bedrock model ARNs if needed
      }),
    );

    // Instantiate the OpenSearch construct
    const insightPulseOpenSearch = new BedrockOpensearchConstruct(this, 'BedrockOpensearchStack');
    const openSearchSecret = insightPulseOpenSearch.openSearchSecret;
    const openSearchDomain = insightPulseOpenSearch.openSearchdomain;

    // Configure OpenSearch access for the analyzer Lambda
    this.configureOpenSearchAccess(analyzerLambda, openSearchSecret, openSearchDomain);

    // Configure OpenSearch access for the search Lambda
    this.configureOpenSearchAccess(searchLambda, openSearchSecret, openSearchDomain);

    // Create connection dynamo DB table
    const connectionsTable = new cdk.aws_dynamodb.Table(this, 'InsightPulseConnections', {
      partitionKey: { name: 'PK', type: cdk.aws_dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: cdk.aws_dynamodb.AttributeType.STRING },
      tableName: 'insightpulse-connections',
      removalPolicy: RemovalPolicy.DESTROY,
      billingMode: cdk.aws_dynamodb.BillingMode.PAY_PER_REQUEST,
    });

    // Create the WebSocket API connection lambda function
    const websocketLambdaProps: NodejsFunctionProps = {
      functionName: webSocketLambdaName,
      runtime: lambda.Runtime.NODEJS_18_X,
      memorySize: 512,
      handler: 'index.websocketEventProcessor',
      timeout: Duration.minutes(15),
      tracing: lambda.Tracing.ACTIVE,
      entry: this.assetPath('src/handlers/index.ts'),
      environment: {
        ...envVariables,
        WEBSOCKET_CONNECTION_TABLE_NAME: connectionsTable.tableName,
      },
    };
    // Create the Node.js Lambda function
    const webSocketEventProcessorLambda = new NodejsFunction(this, webSocketLambdaName, websocketLambdaProps);
    connectionsTable.grantReadWriteData(webSocketEventProcessorLambda);

    // Create the WebSocket API
    const cdkWebSocketProps: WebSocketProps = {
      name: websocketApiName,
      description: 'InsightPulse WebSocket API',
      handler: webSocketEventProcessorLambda,
      domainOptions: {
        domainName,
        subdomainName: wsSubdomainName,
      },
    };

    const websocket = new WebSocket(this, 'WebSocketApi', cdkWebSocketProps);
    const webSocketApiUrl = websocket.webSocketUrl;
    const webSocketConnectionArn = websocket.webSocketApi.arnForExecuteApi();

    webSocketEventProcessorLambda.addToRolePolicy(
      new PolicyStatement({
        actions: ['execute-api:ManageConnections'],
        resources: [webSocketConnectionArn],
      }),
    );

    new cdk.CfnOutput(this, 'WebSocketApiUrl', {
      value: webSocketApiUrl,
    });

    const messageLambdaProps: NodejsFunctionProps = {
      functionName: messageProcessorLambdaName,
      runtime: lambda.Runtime.NODEJS_18_X,
      memorySize: 512,
      handler: 'index.messageProcessor',
      timeout: Duration.minutes(15),
      tracing: lambda.Tracing.ACTIVE,
      entry: this.assetPath('src/handlers/index.ts'),
      environment: {
        ...envVariables,
      },
    };
    // Create the Node.js Lambda function
    const messageProcessorLambda = new NodejsFunction(this, messageProcessorLambdaName, messageLambdaProps);
    messageProcessorLambda.addToRolePolicy(
      new PolicyStatement({
        actions: ['execute-api:Invoke', 'execute-api:ManageConnections'],
        resources: [webSocketConnectionArn],
      }),
    );
    messageProcessorLambda.addEnvironment('WEBSOCKET_API_URL', webSocketApiUrl);

    // Add a new route to the WebSocket API for processing messages
    websocket.webSocketApi.addRoute('onMessage', {
      integration: new WebSocketLambdaIntegration('onMessage', messageProcessorLambda),
    });

    // Grant messageProcessorLambda permission to publish events to the default EventBridge bus
    messageProcessorLambda.addToRolePolicy(
      new cdk.aws_iam.PolicyStatement({
        actions: ['events:PutEvents'], // Allow publishing events
        resources: [eventBus.eventBusArn], // Default EventBridge bus ARN
      }),
    );

    // Attach IAM policy to allow Bedrock invocation
    messageProcessorLambda.addToRolePolicy(
      new cdk.aws_iam.PolicyStatement({
        actions: ['bedrock:InvokeModel'], // Allow invoking Bedrock models
        resources: ['*'], // Replace '*' with specific Bedrock model ARNs if needed
      }),
    );

    // Configure OpenSearch access for the messageProcessor Lambda
    this.configureOpenSearchAccess(messageProcessorLambda, openSearchSecret, openSearchDomain);

    analyzerLambda.addToRolePolicy(
      new PolicyStatement({
        actions: ['execute-api:Invoke', 'execute-api:ManageConnections'],
        resources: [webSocketConnectionArn],
      }),
    );
    connectionsTable.grantReadWriteData(analyzerLambda);
    analyzerLambda.addEnvironment('WEBSOCKET_API_URL', webSocketApiUrl);
    analyzerLambda.addEnvironment('WEBSOCKET_CONNECTION_TABLE_NAME', connectionsTable.tableName);
  }

  // Helper function to resolve asset paths
  private assetPath(pwdRelativePath: string): string {
    if (!process.env.PWD) {
      throw new Error('Missing PWD from environment variables');
    }
    return path.join(process.env.PWD, pwdRelativePath);
  }

  // Helper function to grant OpenSearch permissions and set environment variables
  private configureOpenSearchAccess(
    lambdaFunction: lambda.Function,
    openSearchSecret: secretsmanager.ISecret,
    openSearchDomain: opensearch.Domain,
  ): void {
    openSearchSecret.grantRead(lambdaFunction);
    openSearchDomain.grantReadWrite(lambdaFunction);
    lambdaFunction.addEnvironment('OPENSEARCH_SECRET_ALIAS', openSearchSecret.secretName);
    lambdaFunction.addEnvironment('OPENSEARCH_ENDPOINT', `https://${openSearchDomain.domainEndpoint}`);
  }

  private addCorsOptions(resource: apigateway.IResource) {
    resource.addMethod(
      'OPTIONS',
      new apigateway.MockIntegration({
        integrationResponses: [
          {
            statusCode: '200',
            responseParameters: {
              'method.response.header.Access-Control-Allow-Origin': "'*'",
              'method.response.header.Access-Control-Allow-Headers': "'Content-Type,Authorization'",
              'method.response.header.Access-Control-Allow-Methods': "'OPTIONS,POST,GET'",
            },
          },
        ],
        passthroughBehavior: apigateway.PassthroughBehavior.NEVER,
        requestTemplates: {
          'application/json': '{"statusCode": 200}',
        },
      }),
      {
        methodResponses: [
          {
            statusCode: '200',
            responseParameters: {
              'method.response.header.Access-Control-Allow-Origin': true,
              'method.response.header.Access-Control-Allow-Headers': true,
              'method.response.header.Access-Control-Allow-Methods': true,
            },
          },
        ],
      },
    );
  }
}
