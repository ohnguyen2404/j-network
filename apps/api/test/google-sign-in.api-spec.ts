import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { DATABASE, type Database } from '../src/database/database.js';
import { linkedAccounts, sessions, users } from '../src/database/schema.js';
import { createTestApp } from './create-test-app.js';
import { GoogleBrowser } from './google-browser.js';
import { GoogleStandIn } from './google-stand-in.js';
import { createAccount, logIn } from './log-in.js';
import { resetDatabase } from './reset-database.js';
import { emailsTo, readToken } from './test-mailbox.js';

const password = 'four random words here';
const errorUrl = (code: string) => `https://j-network.test/login?error=${code}`;

describe('Signing up and logging in with Google', () => {
  let app: NestExpressApplication;
  let db: Database;
  let google: GoogleStandIn;
  let browser: GoogleBrowser;
  let testNumber = 0;
  let email: string;

  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(`/api/auth/${path}`).send(body);

  beforeAll(async () => {
    google = new GoogleStandIn();
    app = await createTestApp({ google });
    db = app.get<Database>(DATABASE);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    browser = new GoogleBrowser(app);
    // A new address for each test, so it never finds the emails of another test.
    email = `an${++testNumber}@gmail.com`;
    google.account = { sub: 'google-1', email, email_verified: true, name: 'An Nguyen' };
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates an account and starts our normal session', async () => {
    const response = await browser.signIn(google);

    expect(response.headers.location).toBe('https://j-network.test');
    expect(response.headers['set-cookie']).toContainEqual(
      expect.stringMatching(
        /^session=[\w-]{43}; Path=\/; Max-Age=2592000; HttpOnly; SameSite=Lax$/,
      ),
    );
    expect((await browser.me()).body).toEqual({
      id: expect.any(String),
      email,
      name: 'An Nguyen',
      emailVerified: true,
    });
    await expect(emailsTo(app, email)).resolves.toHaveLength(0);
  });

  it('finds the same account next time, even with another email at Google', async () => {
    await browser.signIn(google);
    const first = await browser.me();
    google.account = { ...google.account, email: 'new-address@gmail.com', email_verified: false };
    const laptop = new GoogleBrowser(app);

    await laptop.signIn(google);

    expect((await laptop.me()).body).toEqual(first.body);
  });

  it('does not log in another Google account that now has the same email', async () => {
    await browser.signIn(google);
    google.account = { ...google.account, sub: 'google-2' };
    const other = new GoogleBrowser(app);

    const response = await other.signIn(google);

    expect(response.headers.location).toBe(errorUrl('EMAIL_ALREADY_USED'));
    expect((await other.me()).status).toBe(401);
  });

  it('does not open a verified account only because the email is the same', async () => {
    await createAccount(app, email);
    await post('verify-email', { token: readToken((await emailsTo(app, email))[0]) });

    const response = await browser.signIn(google);

    expect(response.headers.location).toBe(errorUrl('EMAIL_ALREADY_USED'));
    expect((await browser.me()).status).toBe(401);
    await expect(db.select().from(linkedAccounts)).resolves.toHaveLength(0);
    expect((await post('login', { email, password })).status).toBe(200);
  });

  it('gives an unverified account to the owner of the address, and locks out everyone else', async () => {
    await post('sign-up', { email, password, name: 'Attacker' });
    const attacker = await logIn(app, email);
    await post('forgot-password', { email });
    const [verification, reset] = await emailsTo(app, email);

    await browser.signIn(google);

    expect((await browser.me()).body).toMatchObject({
      email,
      name: 'An Nguyen',
      emailVerified: true,
    });
    const attackerMe = request(app.getHttpServer()).get('/api/auth/me').set('Cookie', attacker);
    expect((await attackerMe).status).toBe(401);
    expect((await post('login', { email, password })).status).toBe(401);
    expect((await post('verify-email', { token: readToken(verification) })).status).toBe(400);
    expect((await post('reset-password', { token: readToken(reset), password })).status).toBe(400);
  });

  it('refuses an address that Google has not verified', async () => {
    google.account.email_verified = false;

    const response = await browser.signIn(google);

    expect(response.headers.location).toBe(errorUrl('GOOGLE_EMAIL_NOT_VERIFIED'));
    await expect(db.select().from(users)).resolves.toHaveLength(0);
  });

  it('creates one account when the same person signs in five times at once', async () => {
    const browsers = Array.from({ length: 5 }, () => new GoogleBrowser(app));

    const responses = await Promise.all(browsers.map((each) => each.signIn(google)));

    expect(new Set(responses.map((response) => response.headers.location))).toEqual(
      new Set(['https://j-network.test']),
    );
    await expect(db.select().from(users)).resolves.toHaveLength(1);
    await expect(db.select().from(sessions)).resolves.toHaveLength(5);
  });

  it('gives the normal answer to a password login for an account without a password', async () => {
    await browser.signIn(google);

    const response = await post('login', { email, password });

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'WRONG_EMAIL_OR_PASSWORD' });
  });

  it.each([
    ['a name that is too long', 'x'.repeat(150), 'x'.repeat(100)],
    ['a name that is cut in the middle of an emoji', `${'x'.repeat(99)}😀`, 'x'.repeat(99)],
    ['an invisible character', 'An\u0000', 'New member'],
    ['an empty name', ' ', 'New member'],
  ])('accepts %s from Google', async (_description, name, saved) => {
    google.account.name = name;

    await browser.signIn(google);

    expect((await browser.me()).body).toMatchObject({ name: saved });
  });
});
