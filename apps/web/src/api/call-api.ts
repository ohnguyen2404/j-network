import type { ApiError, ApiErrorDetail } from '@j-network/api';

/** Everything that can go wrong with a request, in one shape. */
export class ApiFailure extends Error {
  override readonly name = 'ApiFailure';

  constructor(
    /** A fixed word such as "EMAIL_ALREADY_USED". Our code compares this, never the message. */
    readonly code: string,
    /** Written for people. */
    message: string,
    /** 0 when no answer arrived at all. */
    readonly status = 0,
    /** One entry for each wrong field. */
    readonly details: ApiErrorDetail[] = [],
  ) {
    super(message);
  }
}

/**
 * Sends a request to the API and returns the answer.
 *
 * BEST PRACTICE: one function for all requests. Every screen gets the same errors, and nobody can
 * forget to check the status: fetch() itself treats an answer such as "403" as a success.
 *
 * There is no login token here. It is in a cookie that JavaScript can't read, and the browser adds
 * the cookie to each request by itself.
 *
 * TRADE-OFF: we trust that the answer has the type T. Both sides are in this repository and share
 * their types, so that is safe enough here. Check the answers of other companies' APIs with a schema.
 */
export async function callApi<T = void>(
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  body?: object,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      ...(body && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new ApiFailure('NO_CONNECTION', 'We can’t reach J-Network. Check your connection.');
  }

  const text = await response.text();
  if (!response.ok) {
    throw toFailure(response, text);
  }
  // 204 means "done, and there is nothing to tell".
  const answer: T = text === '' ? undefined : JSON.parse(text);
  return answer;
}

function toFailure(response: Response, text: string): ApiFailure {
  let error: Partial<ApiError>;
  try {
    error = JSON.parse(text);
  } catch {
    // Not from our API. Something between the browser and the API answered, because the API is down.
    error = {};
  }
  const { code = 'UNKNOWN_ERROR', details = [] } = error;
  let { message = 'J-Network does not answer. Please try again in a moment.' } = error;

  const seconds = Number(response.headers.get('Retry-After'));
  if (code === 'TOO_MANY_REQUESTS' && seconds > 0) {
    const minutes = Math.ceil(seconds / 60);
    message = `Too many tries. Please try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
  }
  return new ApiFailure(code, message, response.status, details);
}
