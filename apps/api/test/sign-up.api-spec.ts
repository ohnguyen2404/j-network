import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { DATABASE, type Database } from '../src/database/database.js';
import { users } from '../src/database/schema.js';
import { createTestApp } from './create-test-app.js';
import { resetDatabase } from './reset-database.js';

const an = { email: 'an@example.com', password: 'four random words here', name: 'An' };

describe('POST /api/auth/sign-up', () => {
  let app: NestExpressApplication;

  const signUp = (body: object) =>
    request(app.getHttpServer()).post('/api/auth/sign-up').send(body);
  const savedUsers = () => app.get<Database>(DATABASE).select().from(users);

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates an account and answers without the password or its hash', async () => {
    const response = await signUp(an);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(String),
      email: an.email,
      name: 'An',
      emailVerified: false,
    });
  });

  it('saves a hash, not the password', async () => {
    await signUp(an);

    const [user] = await savedUsers();
    expect(user?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(JSON.stringify(user)).not.toContain(an.password);
  });

  it('refuses an email that already has an account, however it is written', async () => {
    await signUp(an);

    const response = await signUp({ ...an, email: '  AN@Example.com ', name: 'Someone else' });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'EMAIL_ALREADY_USED' });
    await expect(savedUsers()).resolves.toMatchObject([{ email: 'an@example.com', name: 'An' }]);
  });

  it('creates only one account when the same sign-up arrives five times at once', async () => {
    const responses = await Promise.all(Array.from({ length: 5 }, () => signUp(an)));

    const statuses = responses.map((response) => response.status).toSorted((a, b) => a - b);
    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    await expect(savedUsers()).resolves.toHaveLength(1);
  });

  it.each([
    ['email', { email: 'not-an-email' }],
    ['password', { password: 'only 14 chars.' }],
    ['password', { password: 'x'.repeat(129) }],
    ['name', { name: '   ' }],
    ['name', { name: 'An\u0000' }],
    ['name', { name: 'x'.repeat(101) }],
  ])('refuses a wrong %s: %j', async (field, change) => {
    const response = await signUp({ ...an, ...change });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED', details: [{ field }] });
    await expect(savedUsers()).resolves.toHaveLength(0);
  });

  it('accepts names from every language', async () => {
    const response = await signUp({ ...an, name: 'Nguyễn Thị Ánh 😀' });

    expect(response.body).toMatchObject({ name: 'Nguyễn Thị Ánh 😀' });
  });
});
