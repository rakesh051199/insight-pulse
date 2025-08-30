import fs from 'fs';
import path from 'path';
import { SourceMapConsumer } from 'source-map';
import { Tracer } from './tracer';

export function traceMethod<T extends (...args: any[]) => Promise<any>>(
  name: string,
  fn: T,
): (...args: Parameters<T>) => Promise<ReturnType<T>> {
  return async (...args: Parameters<T>): Promise<ReturnType<T>> => {
    const start = Date.now();
    try {
      const result = await fn(...args);
      Tracer.capture({
        name,
        durationMs: Date.now() - start,
      });
      return result;
    } catch (error: any) {
      const fallbackCodeBlock = getCodeBlockFromStack(error.stack || '');
      const sourceMappedBlock = await tryGetSourceMappedCodeBlock(error.stack || '');

      Tracer.capture({
        name,
        durationMs: Date.now() - start,
        error: error.message || String(error),
        stack: error.stack,
        codeBlock: sourceMappedBlock?.codeBlock || fallbackCodeBlock,
        sourceFile: sourceMappedBlock?.file,
        originalLine: sourceMappedBlock?.line,
      });

      throw error;
    }
  };
}

export function getCodeBlockFromStack(stack: string, contextLines = 3): string | null {
  // Match the first occurrence of a TypeScript file path with line and column numbers
  const match = stack.match(/\(?([^\s()]+\.ts):(\d+):(\d+)\)?/);
  if (!match) return null;

  const [, relativeFilePath, lineStr] = match;
  const line = parseInt(lineStr, 10);

  // Resolve the absolute path using __dirname
  const absPath = path.resolve(__dirname, `./${relativeFilePath}`);

  try {
    const fileContent = fs.readFileSync(absPath, 'utf-8');
    const fileLines = fileContent.split('\n');
    const start = Math.max(0, line - contextLines - 1);
    const end = Math.min(fileLines.length, line + contextLines);
    return fileLines.slice(start, end).join('\n');
  } catch (error) {
    console.error('Failed to read code block from file', absPath, error);
    return null;
  }
}

export async function getOriginalCodeFromSourceMap(
  stack: string,
  mapFilePath: string,
  sourceRoot: string,
  contextLines = 3,
) {
  const match = stack.match(/\(?([^\s:()]+):(\d+):(\d+)\)?/);
  if (!match) return null;

  const [, , lineStr, columnStr] = match;
  const line = parseInt(lineStr, 10);
  const column = parseInt(columnStr, 10);

  const rawSourceMap = JSON.parse(fs.readFileSync(mapFilePath, 'utf-8'));
  const consumer = await new SourceMapConsumer(rawSourceMap);

  const originalPos = consumer.originalPositionFor({ line, column });

  if (!originalPos.source) return null;

  const originalFilePath = path.resolve(sourceRoot, originalPos.source);
  const fileLines = fs.readFileSync(originalFilePath, 'utf-8').split('\n');
  const start = Math.max(0, originalPos.line! - contextLines - 1);
  const end = Math.min(fileLines.length, originalPos.line! + contextLines);

  return {
    file: originalPos.source,
    line: originalPos.line,
    column: originalPos.column,
    codeBlock: fileLines.slice(start, end).join('\n'),
  };
}

export async function tryGetSourceMappedCodeBlock(stack: string) {
  try {
    const bundlePath = path.resolve(__dirname, './index.js'); // adjust for Lambda layout
    const mapPath = bundlePath + '.map';
    const sourceRoot = path.resolve(__dirname, './src');

    if (!fs.existsSync(mapPath)) {
      console.warn('No source map found at', mapPath);
      return null;
    }

    return await getOriginalCodeFromSourceMap(stack, mapPath, sourceRoot);
  } catch (e) {
    console.error('Failed to parse source map:', e);
    return null;
  }
}
