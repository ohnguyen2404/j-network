import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { Account } from '../src/users/account.js';
import { createTestApp } from './create-test-app.js';
import { createAccount, logIn } from './log-in.js';
import { resetDatabase } from './reset-database.js';

describe('PATCH /api/profiles/:id', () => {
  let app: NestExpressApplication;
  let an: Account;
  let cookie: string;

  const edit = (id: string, body: object) =>
    request(app.getHttpServer()).patch(`/api/profiles/${id}`).set('Cookie', cookie).send(body);
  const viewName = async (id: string): Promise<unknown> =>
    (await request(app.getHttpServer()).get(`/api/profiles/${id}`).set('Cookie', cookie)).body.name;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    an = await createAccount(app, 'an@example.com');
    cookie = await logIn(app, 'an@example.com');
  });

  afterAll(async () => {
    await app.close();
  });

  it('changes your own name and returns the new profile', async () => {
    const response = await edit(an.id, { name: '  Nguyễn An  ' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: an.id, name: 'Nguyễn An' });
    expect(await viewName(an.id)).toBe('Nguyễn An');
  });

  it('accepts your own ID in capital letters', async () => {
    const response = await edit(an.id.toUpperCase(), { name: 'New name' });

    expect(response.status).toBe(200);
  });

  it('refuses to change the profile of someone else', async () => {
    const binh = await createAccount(app, 'binh@example.com');

    const response = await edit(binh.id, { name: 'Changed by An' });

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: 'NOT_YOUR_PROFILE' });
    expect(await viewName(binh.id)).toBe('binh');
  });

  it.each([
    ['missing', {}],
    ['empty', { name: '   ' }],
    ['too long', { name: 'x'.repeat(101) }],
    ['not a text', { name: null }],
  ])('refuses a name that is %s', async (_description, body) => {
    const response = await edit(an.id, body);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ details: [{ field: 'name' }] });
    expect(await viewName(an.id)).toBe('an');
  });
});
