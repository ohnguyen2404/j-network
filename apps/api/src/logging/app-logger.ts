import { ConsoleLogger, type LogLevel } from '@nestjs/common';

import type { Env } from '../config/env.schema.js';
import { getRequestId } from './request-context.js';

/** The NestJS logger, plus the request ID on every line that is written during a request. */
export class AppLogger extends ConsoleLogger {
  constructor(environment: Env['NODE_ENV']) {
    super({
      // BEST PRACTICE: write structured logs, one JSON object on each line. A log tool can then
      // answer "all requests slower than 500 ms". In development we show text for people to read.
      json: environment !== 'development',
      flattenParams: true,

      // BEST PRACTICE: a safety net for private data. The rule is not to log these values at all,
      // but if someone forgets, fields with these names are replaced by "[REDACTED]".
      redact: ['password', 'token', 'secret', 'authorization', 'cookie', 'set-cookie', 'email'],
    });
  }

  /** All log functions (log, warn, error and so on) end up here. */
  protected override printMessages(
    messages: unknown[],
    context?: string,
    logLevel?: LogLevel,
    writeStreamType?: 'stdout' | 'stderr',
    errorStack?: unknown,
    params?: Record<string, unknown>,
  ): void {
    const requestId = getRequestId();
    const allParams = requestId === undefined ? params : { ...params, requestId };
    super.printMessages(messages, context, logLevel, writeStreamType, errorStack, allParams);
  }
}
