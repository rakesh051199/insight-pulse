import pino from 'pino';
import { DynamoDBClient, DynamoDBClientConfig } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';

let client: DynamoDBClient;
const dynamoDBConfig: DynamoDBClientConfig = {
  region: process.env.AWS_REGION_CODE!,
};
client = new DynamoDBClient(dynamoDBConfig);

export const connectHandler = async (
  event: any,
  logger: pino.Logger,
): Promise<{
  statusCode: number;
  body: string;
}> => {
  try {
    logger.info({ message: 'Called the connect handler' }, 'connectHandler');
    const connectionId = event.requestContext?.connectionId;

    const connectionTable = {
      TableName: process.env.WEBSOCKET_CONNECTION_TABLE_NAME ?? '',
      Item: {
        PK: `insightpulse`,
        SK: `connectionId~${connectionId}`,
        created_at: Date.now(),
        connection_id: connectionId,
      },
    };
    const dynamo = DynamoDBDocumentClient.from(client);
    await dynamo.send(new PutCommand(connectionTable));

    return {
      statusCode: 200,
      body: JSON.stringify({ message: 'connect handler route execution was successful.' }),
    };
  } catch (error) {
    logger.error(error, 'catch block connectHandler');
    return {
      statusCode: 422,
      body: JSON.stringify({ message: `ConnectHandler failed to invoke.` }),
    };
  }
};

export const disconnectHandler = async (
  event: any,
  logger: pino.Logger,
): Promise<{
  statusCode: number;
  body: string;
}> => {
  try {
    logger.info({ message: 'Called the disconnect handler' }, 'disconnectHandler');
    const connectionId = event.requestContext?.connectionId;

    const connectionTable = {
      TableName: process.env.WEBSOCKET_CONNECTION_TABLE_NAME ?? '',
      Key: {
        PK: `insightpulse`,
        SK: `connectionId~${connectionId}`,
      },
    };
    const dynamo = DynamoDBDocumentClient.from(client);
    await dynamo.send(new DeleteCommand(connectionTable));
    return {
      statusCode: 200,
      body: JSON.stringify({ message: 'disconnect handler route execution was successful.' }),
    };
  } catch (error) {
    logger.error(error, 'catch block disconnectHandler');
    return {
      statusCode: 500,
      body: JSON.stringify({ message: 'DisconnectHandler failed to invoke.' }),
    };
  }
};
