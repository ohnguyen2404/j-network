import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../src/auth/auth.service.js';
import { PasswordHasher } from '../src/auth/password-hasher.js';
import { SessionsService } from '../src/auth/sessions.service.js';
import { DATABASE, type Database } from '../src/database/database.js';
import { sessions } from '../src/database/schema.js';
import { createTestApp } from './create-test-app.js';
import { resetDatabase } from './reset-database.js';

const an = { email: 'an@example.com', password: 'four random words here', name: 'An' };

describe('POST /api/auth/login', () => {
  let app: NestExpressApplication;

  const login = (body: object) => request(app.getHttpServer()).post('/api/auth/login').send(body);

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await app.get(AuthService).signUp(an);
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers with the account and starts a session that belongs to it', async () => {
    const response = await login({ email: ' An@example.com', password: an.password });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: expect.any(String),
      email: an.email,
      name: 'An',
      emailVerified: false,
    });
    const token = /^session=([\w-]+);/.exec(response.headers['set-cookie']?.[0] ?? '')?.[1];
    await expect(app.get(SessionsService).findAccount(token!)).resolves.toEqual(response.body);
  });

  it('sets a cookie that page scripts and other websites can not use', async () => {
    const response = await login(an);

    expect(response.headers['set-cookie']).toEqual([
      expect.stringMatching(
        /^session=[\w-]{43}; Path=\/; Max-Age=2592000; HttpOnly; SameSite=Lax$/,
      ),
    ]);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrongPassword = await login({ ...an, password: 'four other words here' });
    const unknownEmail = await login({ ...an, email: 'nobody@example.com' });

    for (const response of [wrongPassword, unknownEmail]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        statusCode: 401,
        code: 'WRONG_EMAIL_OR_PASSWORD',
        message: 'The email or the password is wrong',
        details: [],
        requestId: expect.any(String),
      });
      expect(response.headers).not.toHaveProperty('set-cookie');
    }
    await expect(app.get<Database>(DATABASE).select().from(sessions)).resolves.toHaveLength(0);
  });

  it('does the slow password check for an unknown email too', async () => {
    const verify = vi.spyOn(app.get(PasswordHasher), 'verify');

    await login({ ...an, email: 'nobody@example.com' });

    expect(verify).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/^\$argon2id\$/),
      an.password,
    );
    verify.mockRestore();
  });

  it('starts a new session each time, even when the browser already has one', async () => {
    const first = await login(an);
    const cookie = first.headers['set-cookie']?.[0] ?? '';

    const second = await login(an).set('Cookie', cookie);

    expect(second.headers['set-cookie']?.[0]).not.toBe(cookie);
  });

  it('refuses a request without a password', async () => {
    const response = await login({ email: an.email });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ details: [{ field: 'password' }] });
  });
});

describe('The session cookie in production', () => {
  it('is only sent over HTTPS and has the protected "__Host-" name', async () => {
    const app = await createTestApp({ environment: 'production' });
    await resetDatabase(app);
    await app.get(AuthService).signUp(an);

    const response = await request(app.getHttpServer()).post('/api/auth/login').send(an);

    expect(response.headers['set-cookie']).toEqual([
      expect.stringMatching(/^__Host-session=.+; HttpOnly; Secure; SameSite=Lax$/),
    ]);
    await app.close();
  });
});
