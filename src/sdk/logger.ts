import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';

const ebClient = new EventBridgeClient({ region: 'us-west-2' });

const logBuffer: LogPayload[] = []; // Buffer to store logs

interface LogPayload {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  msg: string;
  traceId?: string;
  [key: string]: any;
}

async function emitToAnalyzer(logs: LogPayload[]) {
  await ebClient.send(
    new PutEventsCommand({
      Entries: [
        {
          EventBusName: 'insightpulse',
          Source: 'nebula.logs',
          DetailType: 'analyze-logs',
          Detail: JSON.stringify({ logs }), // Wrap logs in a 'logs' key
        },
      ],
    }),
  );
}

function log(level: LogPayload['level'], msg: string, meta?: Record<string, any>) {
  const entry: LogPayload = {
    timestamp: new Date().toISOString(),
    level,
    msg,
    ...meta,
  };

  logBuffer.push(entry); // Add the log entry to the buffer
  console[level](JSON.stringify(entry)); // Log to the console
}

async function flushLogs() {
  // Print all logs in the buffer before filtering
  console.log('Current log buffer:', JSON.stringify(logBuffer, null, 2));

  // Check if there are any error logs in the buffer
  const hasErrorLogs = logBuffer.some((log) => log.level === 'error');
  if (hasErrorLogs) {
    const logsToFlush = [...logBuffer]; // Copy the buffer
    try {
      await emitToAnalyzer(logsToFlush); // Send all logs to EventBridge
      console.log('Logs successfully flushed to EventBus.');
    } catch (err) {
      console.error('Failed to flush logs to EventBus:', err);
    }
  }
  logBuffer.length = 0; // Clear the buffer
}

export const Logger = {
  info: (msg: string, meta?: Record<string, any>) => log('info', msg, meta),
  warn: (msg: string, meta?: Record<string, any>) => log('warn', msg, meta),
  error: (msg: string, meta?: Record<string, any>) => log('error', msg, meta),
  debug: (msg: string, meta?: Record<string, any>) => log('debug', msg, meta),
};

// Explicitly flush logs at the end of the Lambda handler
export async function flushLogsBeforeExit() {
  console.log('Flushing logs before Lambda exits...');
  await flushLogs();
}
