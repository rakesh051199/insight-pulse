import { Tracer } from './tracer';
import { Logger } from './logger';

export function wrapLambdaHandler<TEvent = any, TResult = any>(
  handler: (event: TEvent, context: any) => Promise<TResult>,
): (event: TEvent, context: any) => Promise<TResult> {
  return async (event: TEvent, context: any): Promise<TResult> => {
    const start = Date.now();
    const functionName = context.functionName || 'LambdaHandler';
    try {
      const result = await handler(event, context);
      Tracer.capture({
        name: functionName,
        durationMs: Date.now() - start,
      });
      return result;
    } catch (error) {
      Tracer.capture({
        name: functionName,
        durationMs: Date.now() - start,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
      Logger.error('Unhandled error in LambdaHandler', { error });
      throw error;
    }
  };
}
