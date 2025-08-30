import { Client } from '@opensearch-project/opensearch';
import { ApiGatewayManagementApi } from '@aws-sdk/client-apigatewaymanagementapi';
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { RegionCode } from './index';

export async function streamToString(stream: any): Promise<string> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream as AsyncIterable<Uint8Array | any>) {
    if (chunk instanceof Uint8Array) {
      chunks.push(chunk);
    } else if (typeof chunk === 'string') {
      chunks.push(Buffer.from(chunk));
    } else if (typeof chunk === 'number') {
      chunks.push(Buffer.from([chunk]));
    } else {
      console.warn('Unknown chunk type:', typeof chunk, chunk);
    }
  }
  const buffer = Buffer.concat(chunks);
  return buffer.toString('utf-8');
}

export async function getCredentials() {
  const secretsClient = new SecretsManagerClient({ region: RegionCode });
  const data = await secretsClient.send(
    new GetSecretValueCommand({
      SecretId: process.env.OPENSEARCH_SECRET_ALIAS,
    }),
  );

  if (!data.SecretString) throw new Error('SecretString is empty');

  const { username, password } = JSON.parse(data.SecretString);
  return { username, password };
}

export const saveToOpenSearch = async (
  prompt: Record<string, string>[],
  response: Record<string, string>[],
  referenceId: string,
) => {
  const { username, password } = await getCredentials();

  const client = new Client({
    node: process.env.OPENSEARCH_ENDPOINT,
    auth: { username, password },
  });

  try {
    const result = await client.update({
      index: 'insightpulse-logs',
      id: referenceId, // Use the unique reference ID as the document ID
      body: {
        doc: {
          prompt: JSON.stringify(prompt), // Convert prompt array to a JSON string
          response: JSON.stringify(response), // Convert response array to a JSON string
          timestamp: new Date().toISOString(),
        },
        doc_as_upsert: true, // If the document does not exist, insert it
      },
    });

    console.log('Document upserted to OpenSearch:', result);
  } catch (err) {
    console.error('Failed to upsert document to OpenSearch:', err);
  }
};

export const sendMessageToWebsocketClient = async (
  type: string,
  data: Record<string, any>,
  connections: Record<string, string>[],
): Promise<any> => {
  try {
    const client = new ApiGatewayManagementApi({ endpoint: process.env.WEBSOCKET_API_URL! });
    const operations = [];
    for (const connection of connections) {
      operations.push(
        client.postToConnection({
          ConnectionId: connection.connection_id,
          Data: JSON.stringify({
            type,
            data,
          }),
        }),
      );
    }
    await Promise.allSettled(operations);
    return {
      statusCode: 200,
      message: 'Successfully sent message to websocket connection.',
    };
  } catch (error: any) {
    console.error('Error sending message to websocket client:', error);
    throw {
      statusCode: error.statusCode ?? 422,
      message: error.message,
    };
  }
};
