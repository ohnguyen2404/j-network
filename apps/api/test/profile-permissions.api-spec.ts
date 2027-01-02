import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { DATABASE, type Database } from '../src/database/database.js';
import { users } from '../src/database/schema.js';
import type { Account } from '../src/users/account.js';
import { createTestApp } from './create-test-app.js';
import { createAccount, logIn } from './log-in.js';
import { resetDatabase } from './reset-database.js';

/**
 * An is the attacker here, and Binh is the person whose profile must stay as it is.
 *
 * BEST PRACTICE: after a refused request, look at the saved data and not only at the status. Code
 * that saves first and checks afterwards also answers 403, but the damage is already done.
 */
describe('Who can edit a profile', () => {
  let app: NestExpressApplication;
  let an: Account;
  let binh: Account;
  let anCookie: string;
  let binhCookie: string;

  const edit = (id: string, cookie: string, body: object = { name: 'Changed' }) =>
    request(app.getHttpServer()).patch(`/api/profiles/${id}`).set('Cookie', cookie).send(body);
  /** Everything that is saved about everyone, in a fixed order. */
  const savedUsers = () => app.get<Database>(DATABASE).select().from(users).orderBy(users.email);

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    an = await createAccount(app, 'an@example.com');
    binh = await createAccount(app, 'binh@example.com');
    anCookie = await logIn(app, 'an@example.com');
    binhCookie = await logIn(app, 'binh@example.com');
  });

  afterAll(async () => {
    await app.close();
  });

  it('lets both people edit their own profile, and only that one changes', async () => {
    const [anBefore, binhBefore] = await savedUsers();

    expect((await edit(an.id, anCookie, { name: 'An Nguyễn' })).status).toBe(200);
    expect(await savedUsers()).toEqual([{ ...anBefore, name: 'An Nguyễn' }, binhBefore]);

    expect((await edit(binh.id, binhCookie, { name: 'Bình Trần' })).status).toBe(200);
    expect(await savedUsers()).toEqual([
      { ...anBefore, name: 'An Nguyễn' },
      { ...binhBefore, name: 'Bình Trần' },
    ]);
  });

  describe('refuses An, and saves nothing,', () => {
    it.each([
      ['with the ID of Binh', () => binh.id, () => ({})],
      ['with the ID of Binh in capital letters', () => binh.id.toUpperCase(), () => ({})],
      [
        'who also claims to be Binh in the body',
        () => binh.id,
        () => ({ id: binh.id, userId: binh.id }),
      ],
      ['with an ID that nobody has', () => '01990000-0000-7000-8000-000000000000', () => ({})],
    ])('%s', async (_description, id, extra) => {
      const before = await savedUsers();

      const response = await edit(id(), anCookie, { name: 'Changed by An', ...extra() });

      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ code: 'NOT_YOUR_PROFILE' });
      expect(await savedUsers()).toEqual(before);
    });
  });

  it('ignores the ID of someone else in the body, and edits the sender', async () => {
    const [anBefore, binhBefore] = await savedUsers();

    const response = await edit(an.id, anCookie, { name: 'New name', id: binh.id });

    expect(response.status).toBe(200);
    expect(await savedUsers()).toEqual([{ ...anBefore, name: 'New name' }, binhBefore]);
  });

  it('changes only the name, whatever else the request contains', async () => {
    const [anBefore, binhBefore] = await savedUsers();

    await edit(an.id, anCookie, {
      name: 'New name',
      email: 'other@example.com',
      emailVerified: true,
      emailVerifiedAt: '2027-01-01T00:00:00Z',
      passwordHash: 'chosen by An',
    });

    expect(await savedUsers()).toEqual([{ ...anBefore, name: 'New name' }, binhBefore]);
  });

  it('refuses someone who is not logged in', async () => {
    const before = await savedUsers();

    const response = await edit(binh.id, '');

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'NOT_LOGGED_IN' });
    expect(await savedUsers()).toEqual(before);
  });

  it('refuses a session that has ended, even for your own profile', async () => {
    const before = await savedUsers();
    await request(app.getHttpServer()).post('/api/auth/logout').set('Cookie', binhCookie);

    const response = await edit(binh.id, binhCookie);

    expect(response.status).toBe(401);
    expect(await savedUsers()).toEqual(before);
  });

  it('refuses another website that uses the cookie of Binh', async () => {
    const before = await savedUsers();

    const response = await edit(binh.id, binhCookie).set('Sec-Fetch-Site', 'cross-site');

    expect(response.status).toBe(403);
    expect(await savedUsers()).toEqual(before);
  });
});
