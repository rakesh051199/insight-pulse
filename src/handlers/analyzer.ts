import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';
import { QueryCommand, DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { DynamoDBClient, DynamoDBClientConfig } from '@aws-sdk/client-dynamodb';

import { RegionCode } from './index';
import { saveToOpenSearch, sendMessageToWebsocketClient, streamToString } from './helper';

const dynamoDBConfig: DynamoDBClientConfig = {
  region: RegionCode,
};
const dbClient: DynamoDBClient = new DynamoDBClient(dynamoDBConfig);

const bedrockClient = new BedrockRuntimeClient({ region: RegionCode });

export async function analyzeLogs(logs: any): Promise<string> {
  let responseBody = '';
  try {
    const prompt = `
Analyze the following logs and provide:
1. The Root Cause of the error.
2. Recommended Fixes or Improvements.

Logs: ${JSON.stringify(logs, null, 2)}
`;

    console.log('Prompt for model:', prompt);
    // Create the command to invoke the model
    const command = new InvokeModelCommand({
      modelId: 'anthropic.claude-3-sonnet-20240229-v1:0',
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify({
        anthropic_version: 'bedrock-2023-05-31',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 1000,
        temperature: 0.3,
      }),
    });

    const response = await bedrockClient.send(command);

    const decoder = new TextDecoder();

    if (response.body && Symbol.asyncIterator in response.body) {
      console.log('Streaming response detected...');
      for await (const chunk of response.body as AsyncIterable<Uint8Array>) {
        const decoded = decoder.decode(chunk, { stream: true });
        const lines = decoded.split('\n');

        for (const line of lines) {
          if (line.trim()) {
            try {
              const json = JSON.parse(line);
              const text = json?.delta?.text;
              if (text) {
                responseBody += text;
              }
            } catch (err) {
              console.error('Failed to parse JSON chunk:', line, err);
            }
          }
        }
      }
      responseBody += decoder.decode(); // finalize decoding
    } else {
      console.log('Non-streaming response received. Reading full body...');
      const fullBody = await streamToString(response.body);
      responseBody = fullBody;
    }

    const promptObject = [
      {
        role: 'user',
        content: prompt,
      },
    ];
    const parsedResponse = JSON.parse(responseBody);
    await websocketClientNotification(promptObject, parsedResponse?.content);
    await saveToOpenSearch(promptObject, parsedResponse?.content, parsedResponse?.id);

    return responseBody || 'No response from model';
  } catch (err) {
    console.error('Error processing model response:', err);
    return responseBody || 'Failed to parse response';
  }
}

export const websocketClientNotification = async (
  prompt: Record<string, string>[],
  response: Record<string, string>[],
): Promise<void> => {
  const dynamo = DynamoDBDocumentClient.from(dbClient);
  const queryParams = {
    TableName: process.env.WEBSOCKET_CONNECTION_TABLE_NAME ?? '',
    KeyConditionExpression: 'PK = :partitionKey',
    ExpressionAttributeValues: {
      ':partitionKey': 'insightpulse',
    },
    ProjectionExpression: 'connection_id',
  };

  try {
    const queryResult = await dynamo.send(new QueryCommand(queryParams));
    const connections = queryResult.Items || [];
    if (connections.length === 0) {
      return;
    }
    const data = {
      prompt,
      response,
      timestamp: new Date().toISOString(),
    };
    await sendMessageToWebsocketClient('notification', data, connections);
  } catch (error) {
    console.error('Error querying connection IDs:', error);
    throw new Error(`Failed to query connection IDs: ${error}`);
  }
};
