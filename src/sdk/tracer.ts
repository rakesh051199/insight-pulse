import { Logger } from './logger';

interface TracePayload {
  name: string;
  durationMs: number;
  error?: string;
  stack?: string;
  codeBlock?: string | null;
  sourceFile?: string;
  originalLine?: number | null;
}

export const Tracer = {
  capture: (trace: TracePayload) => {
    Logger.info('Trace', trace);
  },
};
