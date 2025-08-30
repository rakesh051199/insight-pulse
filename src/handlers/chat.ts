import pino from 'pino';
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';

import { RegionCode } from './index';
import { saveToOpenSearch, sendMessageToWebsocketClient, streamToString } from './helper';
import { traceMethod } from '../sdk/index';

const bedrockClient = new BedrockRuntimeClient({ region: RegionCode });

export const messageHandler = traceMethod(
  'messageHandler',
  async (event: any, logger: pino.Logger): Promise<string> => {
    let responseBody = '';
    try {
      logger.info({ message: 'Called the message handler' }, 'messageHandler');
      const connectionId = event.requestContext?.connectionId;
      const body = JSON.parse(event.body);
      const { query, context } = body;

      // Generate the prompt based on input
      const prompt = generatePrompt(query, context);
      if (!prompt) {
        await handleMissingQuery(connectionId);
        throw new Error('Query is required to generate a prompt.');
      }

      console.log('Prompt for model:', prompt);

      // Invoke the model with the generated prompt
      const response = await invokeModel(prompt);

      // Process the response (streaming or non-streaming)
      responseBody = await processResponse(response);

      // Prepare and send the response data
      const parsedResponse = JSON.parse(responseBody);
      const data = {
        prompt: [{ role: 'user', content: prompt }],
        response: parsedResponse?.content,
        timestamp: new Date().toISOString(),
      };

      await saveToOpenSearch(data.prompt, data.response, parsedResponse?.id);
      await sendMessageToWebsocketClient('onMessage', data, [{ connection_id: connectionId }]);

      return responseBody || 'No response from model';
    } catch (err) {
      logger.error(err, 'Error processing model response');
      return responseBody || 'Failed to parse response';
    }
  },
);

// Helper function to generate the prompt
function generatePrompt(query: string | undefined, context: string | undefined): string | null {
  if (query && context) {
    return `
You provided the following response:
${context}

To the following response I wanted to know more and below is my query:
${query}
`;
  } else if (query) {
    return `
Below is my query:
${query}
`;
  }
  return null; // Return null if query is missing
}

// Helper function to handle missing query
async function handleMissingQuery(connectionId: string): Promise<void> {
  const data = {
    prompt: [],
    response: 'To provide you more information, you must ask a question.',
    timestamp: new Date().toISOString(),
  };
  await sendMessageToWebsocketClient('onMessage', data, [{ connection_id: connectionId }]);
}

// Helper function to invoke the model
async function invokeModel(prompt: string): Promise<any> {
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
  return bedrockClient.send(command);
}

// Helper function to process the model response
async function processResponse(response: any): Promise<string> {
  const decoder = new TextDecoder();
  let responseBody = '';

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
    responseBody += decoder.decode(); // Finalize decoding
  } else {
    console.log('Non-streaming response received. Reading full body...');
    responseBody = await streamToString(response.body);
  }

  return responseBody;
}
