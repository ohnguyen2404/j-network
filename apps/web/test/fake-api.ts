import type { Account, ApiErrorDetail } from '@j-network/api';
import { vi } from 'vitest';

export const an: Account = {
  id: '0199aaaa-0000-7000-8000-000000000001',
  email: 'an@example.com',
  name: 'An',
  emailVerified: true,
};

interface Answer {
  status: number;
  body?: object;
  headers?: Record<string, string>;
}

/** An answer when everything went well. Without a body it is a 204. */
export function ok(body?: object): Answer {
  return body ? { status: 200, body } : { status: 204 };
}

/** An error in the shape that the real API uses. */
export function fail(
  status: number,
  code: string,
  { details = [], headers }: { details?: ApiErrorDetail[]; headers?: Record<string, string> } = {},
): Answer {
  const body = { statusCode: status, code, message: `Message of ${code}`, details, requestId: '1' };
  return { status, body, ...(headers && { headers }) };
}

/**
 * Plays the part of the API. The key is for example "POST /auth/login". Change the returned answers
 * during a test to play a server whose data has changed.
 *
 * It replaces only fetch(), so everything else in the web app runs as in the browser. What it can't
 * show is whether the real API answers like this. The shared types and the browser test do that.
 */
export function fakeApi(answers: Record<string, Answer>) {
  const requests: { name: string; body: unknown }[] = [];
  const current: Record<string, Answer> = {
    'GET /auth/me': fail(401, 'NOT_LOGGED_IN'),
    ...answers,
  };

  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit = {}) => {
    const name = `${method} ${path.replace(/^\/api/, '')}`;
    requests.push({ name, body: typeof body === 'string' ? JSON.parse(body) : undefined });
    const answer = current[name];
    if (!answer) {
      throw new Error(`The fake API has no answer for ${name}`);
    }
    return new Response(answer.body ? JSON.stringify(answer.body) : null, {
      status: answer.status,
      ...(answer.headers && { headers: answer.headers }),
    });
  });

  return {
    answers: current,
    /** The bodies that were sent to one address, oldest first. */
    sentTo: (name: string) =>
      requests.filter((request) => request.name === name).map(({ body }) => body),
  };
}
