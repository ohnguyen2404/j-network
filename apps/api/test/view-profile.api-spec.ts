import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { Account } from '../src/users/account.js';
import { createTestApp } from './create-test-app.js';
import { createAccount, logIn } from './log-in.js';
import { resetDatabase } from './reset-database.js';

describe('GET /api/profiles/:id', () => {
  let app: NestExpressApplication;
  let an: Account;
  let binh: Account;
  let cookie: string;

  const view = (id: string) =>
    request(app.getHttpServer()).get(`/api/profiles/${id}`).set('Cookie', cookie);

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    an = await createAccount(app, 'an@example.com');
    binh = await createAccount(app, 'binh@example.com');
    cookie = await logIn(app, 'an@example.com');
  });

  afterAll(async () => {
    await app.close();
  });

  it('shows the public fields of another person, and nothing else', async () => {
    const response = await view(binh.id);

    expect(response.status).toBe(200);
    // toEqual() also fails for a field that is not listed here, such as the email.
    expect(response.body).toEqual({ id: binh.id, name: 'binh' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('shows people their own profile in the same way', async () => {
    const response = await view(an.id);

    expect(response.body).toEqual({ id: an.id, name: 'an' });
  });

  it('finds a person when the ID is written in capital letters', async () => {
    const response = await view(binh.id.toUpperCase());

    expect(response.body).toMatchObject({ id: binh.id });
  });

  it('answers 404 when nobody has this ID', async () => {
    const response = await view('01990000-0000-7000-8000-000000000000');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'PROFILE_NOT_FOUND' });
  });

  it('answers 400 when the ID is not a UUID', async () => {
    const response = await view('binh');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ field: 'id' }],
    });
  });

  it('needs a session', async () => {
    cookie = '';

    const response = await view(binh.id);

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'NOT_LOGGED_IN' });
  });
});
