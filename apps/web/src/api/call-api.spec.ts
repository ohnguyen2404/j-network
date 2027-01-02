import { expect, it, vi } from 'vitest';

import { fail, fakeApi, ok } from '../../test/fake-api';
import { ApiFailure, callApi } from './call-api';

it('sends the body as JSON and returns the answer', async () => {
  const api = fakeApi({ 'POST /things': ok({ id: 1 }) });

  await expect(callApi('POST', '/things', { name: 'a' })).resolves.toEqual({ id: 1 });
  expect(api.sentTo('POST /things')).toEqual([{ name: 'a' }]);
});

it('turns an error of the API into an ApiFailure', async () => {
  const details = [{ field: 'email', message: 'Invalid email address' }];
  fakeApi({ 'GET /things': fail(400, 'VALIDATION_FAILED', { details }) });

  const error: unknown = await callApi('GET', '/things').catch((reason: unknown) => reason);

  expect(error).toBeInstanceOf(ApiFailure);
  expect(error).toMatchObject({ code: 'VALIDATION_FAILED', status: 400, details });
});

it.each([
  ['59', 'Too many tries. Please try again in 1 minute.'],
  ['61', 'Too many tries. Please try again in 2 minutes.'],
])('says how long to wait after too many tries (%s seconds)', async (seconds, message) => {
  fakeApi({
    'GET /things': fail(429, 'TOO_MANY_REQUESTS', { headers: { 'Retry-After': seconds } }),
  });

  await expect(callApi('GET', '/things')).rejects.toThrow(message);
});

it('understands an answer that is not from our API', async () => {
  vi.stubGlobal('fetch', async () => new Response('<h1>Bad gateway</h1>', { status: 502 }));

  await expect(callApi('GET', '/things')).rejects.toMatchObject({
    code: 'UNKNOWN_ERROR',
    status: 502,
  });
});

it('understands that there is no connection', async () => {
  vi.stubGlobal('fetch', async () => {
    throw new TypeError('Failed to fetch');
  });

  await expect(callApi('GET', '/things')).rejects.toMatchObject({ code: 'NO_CONNECTION' });
});
