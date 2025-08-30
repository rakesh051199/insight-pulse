import pino from 'pino';
import { APIGatewayEvent } from 'aws-lambda';
import { promises as fs } from 'fs';
import { traceMethod } from '../sdk/index';

// Custom error types
class CustomError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CustomError';
  }
}

class FileReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FileReadError';
  }
}

class JSONParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JSONParseError';
  }
}

class DatabaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatabaseError';
  }
}

// Simulated DB query
async function mockDbQuery(userId: string) {
  // Simulate a failure
  throw new Error(`DB connection timed out while fetching user ${userId}`);
}

export const sayHello = traceMethod('sayHello', async (event: APIGatewayEvent, logger: pino.Logger) => {
  logger.info({ query: event.queryStringParameters }, 'Received event');

  try {
    if (event.queryStringParameters?.fail === 'true') {
      logger.warn('Intentional failure triggered');
      throw new CustomError('Intentional failure triggered by query parameter');
    }

    if (event.queryStringParameters?.fileError === 'true') {
      const filePath = '/path/to/nonexistent/file.txt';
      try {
        logger.debug({ filePath }, 'Attempting to read file');
        const content = await fs.readFile(filePath, { encoding: 'utf-8' });
        logger.info({ content }, 'Successfully read file');
        return {
          statusCode: 200,
          body: JSON.stringify({ message: `File content: ${content}` }),
        };
      } catch (err: any) {
        logger.error({ err }, 'Failed to read file');
        throw new FileReadError(`Unable to read file at ${filePath}: ${err.message}`);
      }
    }

    if (event.queryStringParameters?.jsonError === 'true') {
      const invalidJson = '{"key": "value"';
      try {
        logger.debug({ invalidJson }, 'Attempting to parse invalid JSON');
        const parsed = JSON.parse(invalidJson);
        return {
          statusCode: 200,
          body: JSON.stringify({ message: `Parsed JSON: ${parsed}` }),
        };
      } catch (err: any) {
        logger.error({ err }, 'JSON parsing failed');
        throw new JSONParseError(`Invalid JSON: ${err.message}`);
      }
    }

    if (event.queryStringParameters?.dbError === 'true') {
      const userId = '12345';
      try {
        logger.debug({ userId }, 'Querying database for user');
        const result = await mockDbQuery(userId); // This will throw
        logger.info({ result }, 'Database query succeeded');
        return {
          statusCode: 200,
          body: JSON.stringify({ message: `User info: ${result}` }),
        };
      } catch (err: any) {
        logger.error({ err }, 'Database query failed');
        throw new DatabaseError(`Failed to query database: ${err.message}`);
      }
    }

    logger.info('Returning default success response');
    return { message: 'Hello from InsightPulse Lambda!' };
  } catch (error: any) {
    logger.error({ error, query: event.queryStringParameters }, 'Unhandled error occurred');
    throw error;
  }
});
