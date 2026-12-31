import { AsyncLocalStorage } from 'node:async_hooks';

interface RequestContext {
  requestId: string;
}

/**
 * Remembers which request the running code belongs to.
 *
 * The server works on many requests at the same time, so a normal global variable would mix them
 * up. AsyncLocalStorage keeps one value for each request, also after an "await". It is a little
 * like React context: code deep inside can read the value, and nobody has to pass it down.
 */
export const requestContext = new AsyncLocalStorage<RequestContext>();

export function getRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}
