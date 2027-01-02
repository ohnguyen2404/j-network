import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

import { PasswordHasher } from '../src/auth/password-hasher.js';
import { createTestApp } from './create-test-app.js';
import { createAccount, logIn } from './log-in.js';
import { resetDatabase } from './reset-database.js';

const MINUTE = 60_000;

describe('Limits for login and sign-up', () => {
  let app: NestExpressApplication;
  let verify: MockInstance<PasswordHasher['verify']>;

  const post = (path: string, body: object) => request(app.getHttpServer()).post(path).send(body);
  const login = (email: unknown, password = 'a wrong password') =>
    post('/api/auth/login', { email, password });

  /** Sends requests one after another and returns their statuses. */
  async function statuses(count: number, send: (i: number) => request.Test): Promise<number[]> {
    const result: number[] = [];
    for (let i = 0; i < count; i++) {
      // oxlint-disable-next-line no-await-in-loop -- the order matters here
      result.push((await send(i)).status);
    }
    return result;
  }

  // Each test gets a new app, because the counters live in its memory.
  beforeEach(async () => {
    app = await createTestApp({ rateLimits: true });
    await resetDatabase(app);
    await createAccount(app, 'an@example.com');
    // The real check is slow, and these tests only count how often it runs.
    verify = vi.spyOn(app.get(PasswordHasher), 'verify').mockResolvedValue(false);
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await app.close();
  });

  it('stops the 11th try on one account, before the slow password check', async () => {
    await expect(statuses(10, () => login('an@example.com'))).resolves.toEqual(
      Array.from({ length: 10 }, () => 401),
    );

    const response = await login('an@example.com');

    expect(response.status).toBe(429);
    expect(response.body).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
    const secondsToWait = Number(response.headers['retry-after']);
    expect(secondsToWait).toBeGreaterThan(14 * 60);
    expect(secondsToWait).toBeLessThanOrEqual(15 * 60);
    expect(verify).toHaveBeenCalledTimes(10);
  });

  it('can not be avoided with capital letters or an invented address', async () => {
    await statuses(10, () => login('an@example.com'));

    const otherSpelling = await login('  AN@example.com');
    const otherAddress = await login('an@example.com').set('X-Forwarded-For', '203.0.113.7');

    expect(otherSpelling.status).toBe(429);
    expect(otherAddress.status).toBe(429);
  });

  it('does not stop tries on another account', async () => {
    await statuses(11, () => login('an@example.com'));

    const response = await login('binh@example.com');

    expect(response.status).toBe(401);
  });

  it('allows the login again after 15 minutes', async () => {
    // Only the clock is fake. Timers stay real, because the server needs them to answer.
    vi.useFakeTimers({ toFake: ['Date'] });
    await statuses(10, () => login('an@example.com'));
    await expect(statuses(1, () => login('an@example.com'))).resolves.toEqual([429]);

    vi.setSystemTime(Date.now() + 15 * MINUTE + 1000);

    await expect(statuses(1, () => login('an@example.com'))).resolves.toEqual([401]);
  });

  it('stops the 51st try from one address, even with a different email each time', async () => {
    const result = await statuses(51, (i) => login(`person${i}@example.com`));

    expect(result.slice(0, 50)).not.toContain(429);
    expect(result[50]).toBe(429);
  });

  it('answers with a normal validation error when the email is not a text', async () => {
    const response = await login({ $ne: null });

    expect(response.status).toBe(400);
  });

  it('stops the 11th sign-up from one address within an hour', async () => {
    vi.spyOn(app.get(PasswordHasher), 'hash').mockResolvedValue('not a real hash');
    const signUp = (i: number) =>
      post('/api/auth/sign-up', {
        email: `person${i}@example.com`,
        password: 'four random words here',
        name: 'Person',
      });

    const result = await statuses(11, signUp);

    expect(result).toEqual([...Array.from({ length: 10 }, () => 201), 429]);
  });

  it('stops the 6th request for a new password for one email, also for an unknown one', async () => {
    const forgot = (email: string) => post('/api/auth/forgot-password', { email });

    const known = await statuses(6, () => forgot('an@example.com'));
    const unknown = await statuses(4, () => forgot('nobody@example.com'));

    expect(known).toEqual([204, 204, 204, 204, 204, 429]);
    // The "address" limit of 10 an hour counts both emails together.
    expect(unknown).toEqual([204, 204, 204, 204]);
    await expect(statuses(1, () => forgot('other@example.com'))).resolves.toEqual([429]);
  });

  it('stops the 11th wrong password of someone who is logged in, also from other devices', async () => {
    verify.mockResolvedValue(true);
    const [phone, laptop] = [
      await logIn(app, 'an@example.com'),
      await logIn(app, 'an@example.com'),
    ];
    verify.mockResolvedValue(false);
    const unlink = (cookie: string) =>
      post('/api/auth/google/unlink', { password: 'a wrong password' }).set('Cookie', cookie);

    const result = await statuses(11, (i) => unlink(i % 2 === 0 ? phone : laptop));

    expect(result).toEqual([...Array.from({ length: 10 }, () => 403), 429]);
  });

  it('does not limit other endpoints', async () => {
    const result = await statuses(60, () => request(app.getHttpServer()).get('/api/health/live'));

    expect(new Set(result)).toEqual(new Set([200]));
  });
});
