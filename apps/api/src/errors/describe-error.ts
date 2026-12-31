import { DrizzleQueryError } from 'drizzle-orm/errors';

/**
 * Turns an error into text for the log.
 *
 * BEST PRACTICE: keep private data out of the logs. Many people and tools can read them, and they
 * are stored for a long time. When a query fails, Drizzle puts the values of the query in the
 * message, for example an email address. We log only the SQL, where the values are just $1 and $2.
 */
export function describeError(error: unknown): string {
  if (error instanceof DrizzleQueryError) {
    const reason = error.cause ? `\nReason: ${describeError(error.cause)}` : '';
    return `Failed query: ${error.query}${reason}`;
  }
  if (error instanceof Error) {
    return error.stack ?? error.message;
  }
  return `A value that is not an Error was thrown (type: ${typeof error})`;
}
