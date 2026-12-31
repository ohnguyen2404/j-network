import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createTestApp } from './create-test-app.js';
import { createAccount, logIn } from './log-in.js';
import { resetDatabase } from './reset-database.js';

describe('Requests from other websites', () => {
  let app: NestExpressApplication;
  let cookie: string;

  /** Sends a request that changes something, with the login cookie and the given headers. */
  const logoutAll = (headers: Record<string, string>) =>
    request(app.getHttpServer())
      .post('/api/auth/logout-all')
      .set({ Host: 'j-network.test', Cookie: cookie, ...headers });

  const me = (headers: Record<string, string> = {}) =>
    request(app.getHttpServer())
      .get('/api/auth/me')
      .set({ Cookie: cookie, ...headers });

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await createAccount(app, 'an@example.com');
    cookie = await logIn(app, 'an@example.com');
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    ['another website', { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.test' }],
    ['a neighbouring address', { 'Sec-Fetch-Site': 'same-site' }],
    ['another website, in an old browser', { Origin: 'https://evil.test' }],
    ['a page that hides its address', { Origin: 'null' }],
  ])('refuses a change from %s, and changes nothing', async (_description, headers) => {
    const response = await logoutAll(headers);

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    const afterwards = await me();
    expect(afterwards.status).toBe(200);
  });

  it.each([
    ['our own web app', { 'Sec-Fetch-Site': 'same-origin', Origin: 'https://j-network.test' }],
    ['our own web app, in an old browser', { Origin: 'https://j-network.test' }],
    ['a program that is not a browser', {}],
  ])('accepts a change from %s', async (_description, headers) => {
    const response = await logoutAll(headers);

    expect(response.status).toBe(204);
  });

  // Otherwise a bad website could log you in to the attacker's account without you noticing, and
  // you would write your private messages there.
  it('protects the login too, although nobody is logged in yet', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ email: 'an@example.com', password: 'four random words here' });

    expect(response.status).toBe(403);
    expect(response.headers).not.toHaveProperty('set-cookie');
  });

  it('still accepts reading, so links from other websites work', async () => {
    const response = await me({ 'Sec-Fetch-Site': 'cross-site' });

    expect(response.status).toBe(200);
  });
});
