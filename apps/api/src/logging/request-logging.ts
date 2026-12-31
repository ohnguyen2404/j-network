import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

import { requestContext } from './request-context.js';

const logger = new Logger('Request');

/**
 * Gives each request an ID and writes one log line when it is finished.
 *
 * BEST PRACTICE: put the request ID in every log line, in the response header and in every error.
 * When a user reports a problem with an ID, one search finds everything that request did.
 *
 * TRADE-OFF: we always make a new ID and ignore one sent by the caller, because a stranger could
 * send misleading text. A larger app, with several servers calling each other, accepts the ID
 * from its own servers, so one ID follows the request through all of them.
 */
export function requestLogging(request: Request, response: Response, next: NextFunction): void {
  const requestId = randomUUID();
  const startedAt = performance.now();
  response.setHeader('X-Request-Id', requestId);

  requestContext.run({ requestId }, () => {
    // "close" also happens when the visitor leaves early, so those requests are logged too.
    // bind() keeps the request ID, because this function runs later, when the answer is sent.
    response.once(
      'close',
      AsyncLocalStorage.bind(() => {
        logger.log('Request finished', {
          method: request.method,
          route: getRoutePattern(request),
          statusCode: response.statusCode,
          durationMs: Math.round(performance.now() - startedAt),
          completed: response.writableFinished,
        });
      }),
    );
    next();
  });
}

/**
 * BEST PRACTICE: log the pattern of the address ("/api/users/:id"), not the real one. Real
 * addresses can contain private data, such as a search text or the secret code of a
 * "reset my password" link. For the same reason we don't log bodies, cookies or IP addresses.
 */
function getRoutePattern(request: Request): string {
  const route: unknown = request.route;
  if (typeof route === 'object' && route !== null && 'path' in route) {
    return String(route.path);
  }
  return 'no matching route';
}
