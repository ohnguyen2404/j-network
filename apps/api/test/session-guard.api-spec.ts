import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { DATABASE, type Database } from '../src/database/database.js';
import { sessions } from '../src/database/schema.js';
import { createTestApp } from './create-test-app.js';
import { createAccount, logIn } from './log-in.js';
import { resetDatabase } from './reset-database.js';

const secretWork = vi.fn<() => string>(() => 'private data');

/** Exists only in this test: an endpoint whose author forgot to think about access. */
@Controller('test-forgotten')
class TestForgottenController {
  @Get()
  read(): string {
    return secretWork();
  }
}

describe('Protected endpoints', () => {
  let app: NestExpressApplication;

  const get = (path: string, cookie = '') =>
    request(app.getHttpServer()).get(path).set('Cookie', cookie);

  beforeAll(async () => {
    app = await createTestApp({ controllers: [TestForgottenController] });
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await createAccount(app, 'an@example.com');
    await createAccount(app, 'binh@example.com');
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/auth/me returns the account of each person', async () => {
    const an = await get('/api/auth/me', await logIn(app, 'an@example.com'));
    const binh = await get('/api/auth/me', await logIn(app, 'binh@example.com'));

    expect(an.status).toBe(200);
    expect(an.body).toEqual({
      id: expect.any(String),
      email: 'an@example.com',
      name: 'an',
      emailVerified: false,
    });
    expect(binh.body).toMatchObject({ email: 'binh@example.com' });
  });

  it('tells the browser not to save the answer', async () => {
    const response = await get('/api/auth/me', await logIn(app, 'an@example.com'));

    expect(response.headers['cache-control']).toBe('no-store');
  });

  it.each([
    ['no cookie', ''],
    ['an empty token', 'session='],
    ['an invented token', `session=${'x'.repeat(43)}`],
    ['a broken cookie', 'session=%E0%A4%A; ;;='],
  ])('refuses a request with %s', async (_description, cookie) => {
    const response = await get('/api/auth/me', cookie);

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ statusCode: 401, code: 'NOT_LOGGED_IN' });
  });

  it('refuses a session that has expired', async () => {
    const cookie = await logIn(app, 'an@example.com');
    await app
      .get<Database>(DATABASE)
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) });

    const response = await get('/api/auth/me', cookie);

    expect(response.status).toBe(401);
  });

  it('protects an endpoint by itself, before any of its code runs', async () => {
    const stranger = await get('/api/test-forgotten');
    expect(stranger.status).toBe(401);
    expect(secretWork).not.toHaveBeenCalled();

    const an = await get('/api/test-forgotten', await logIn(app, 'an@example.com'));
    expect(an.text).toBe('private data');
  });

  it('keeps the health check open for everyone', async () => {
    const response = await get('/api/health/live');

    expect(response.status).toBe(200);
  });
});
