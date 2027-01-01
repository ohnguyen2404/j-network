import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { googleUrlSchema } from '../src/auth/google/google.schemas.js';
import { DATABASE, type Database } from '../src/database/database.js';
import { linkedAccounts, users } from '../src/database/schema.js';
import { createTestApp } from './create-test-app.js';
import { GoogleBrowser } from './google-browser.js';
import { GoogleStandIn } from './google-stand-in.js';
import { createAccount } from './log-in.js';
import { resetDatabase } from './reset-database.js';
import { emailsTo } from './test-mailbox.js';

const password = 'four random words here';
const settingsUrl = 'https://j-network.test/settings';

describe('Linking and unlinking Google', () => {
  let app: NestExpressApplication;
  let db: Database;
  let google: GoogleStandIn;
  let browser: GoogleBrowser;
  let email: string;
  let testNumber = 0;

  const savedLinks = () => db.select().from(linkedAccounts);

  /** Asks to link, and returns Google's address. */
  async function startLink(): Promise<string> {
    const { body } = await browser.post('google/link', { password });
    return googleUrlSchema.parse(body).url;
  }

  const link = async () => browser.comeBack(google.approve(await startLink()));

  beforeAll(async () => {
    google = new GoogleStandIn();
    app = await createTestApp({ google });
    db = app.get<Database>(DATABASE);
  });

  // Each test starts with someone who has a verified account with a password, and is logged in.
  beforeEach(async () => {
    await resetDatabase(app);
    email = `an${++testNumber}@example.com`;
    await createAccount(app, email);
    await db.update(users).set({ emailVerifiedAt: new Date() });
    google.account = { sub: 'google-1', email: 'other@gmail.com', email_verified: true, name: 'A' };
    browser = new GoogleBrowser(app);
    await browser.logIn(email);
  });

  afterAll(async () => {
    await app.close();
  });

  it('links Google, and afterwards both ways open the same account', async () => {
    const response = await link();

    expect(response.headers.location).toBe(settingsUrl);
    expect((await browser.get('login-methods')).body).toEqual({ password: true, google: true });
    const phone = new GoogleBrowser(app);
    await phone.signIn(google);
    expect((await phone.me()).body).toMatchObject({ email });
  });

  it('tells the person by email, for linking and for unlinking', async () => {
    await link();
    await browser.post('google/unlink', { password });

    const sent = await emailsTo(app, email);

    expect(sent.slice(1).map(({ subject }) => subject)).toEqual([
      'A Google account was linked',
      'Your Google account was unlinked',
    ]);
  });

  it('asks for the password again', async () => {
    const wrong = { password: 'a wrong password' };

    const linking = await browser.post('google/link', wrong);
    await link();
    const unlinking = await browser.post('google/unlink', wrong);

    for (const response of [linking, unlinking]) {
      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ code: 'WRONG_PASSWORD' });
    }
    expect(linking.headers).not.toHaveProperty('set-cookie');
    await expect(savedLinks()).resolves.toHaveLength(1);
  });

  it('refuses to link when the address here is not verified', async () => {
    await db.update(users).set({ emailVerifiedAt: null });

    const response = await browser.post('google/link', { password });

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
  });

  it('refuses a Google account that belongs to someone else', async () => {
    await new GoogleBrowser(app).signIn(google);

    const response = await link();

    expect(response.headers.location).toBe(
      `${settingsUrl}?error=GOOGLE_ACCOUNT_USED_BY_SOMEONE_ELSE`,
    );
    expect((await browser.get('login-methods')).body).toEqual({ password: true, google: false });
  });

  it('refuses a second Google account', async () => {
    const startedEarlier = await startLink();
    const laptop = browser;
    browser = new GoogleBrowser(app);
    await browser.logIn(email);
    await link();
    google.account.sub = 'google-2';

    const atTheStart = await browser.post('google/link', { password });
    const atTheEnd = await laptop.comeBack(google.approve(startedEarlier));

    expect(atTheStart.status).toBe(409);
    expect(atTheStart.body).toMatchObject({ code: 'GOOGLE_ALREADY_LINKED' });
    expect(atTheEnd.headers.location).toBe(`${settingsUrl}?error=GOOGLE_ALREADY_LINKED`);
    await expect(savedLinks()).resolves.toMatchObject([{ providerAccountId: 'google-1' }]);
  });

  it('links nothing when someone else has logged in meanwhile, or nobody is', async () => {
    await createAccount(app, 'binh@example.com');
    const first = await startLink();
    await browser.logIn('binh@example.com');
    const otherPerson = await browser.comeBack(google.approve(first));

    await browser.logIn(email);
    const second = await startLink();
    await browser.post('logout');
    const nobody = await browser.comeBack(google.approve(second));

    for (const response of [otherPerson, nobody]) {
      expect(response.headers.location).toBe(`${settingsUrl}?error=NOT_LOGGED_IN`);
    }
    await expect(savedLinks()).resolves.toHaveLength(0);
  });

  it('unlinks Google, and the password still works', async () => {
    await link();

    const response = await browser.post('google/unlink', { password });

    expect(response.status).toBe(204);
    expect((await browser.get('login-methods')).body).toEqual({ password: true, google: false });
    expect((await browser.post('login', { email, password })).status).toBe(200);
  });

  it('does not unlink the only way to log in', async () => {
    const googleOnly = new GoogleBrowser(app);
    await googleOnly.signIn(google);

    const response = await googleOnly.post('google/unlink', { password });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'NO_PASSWORD' });
    expect((await googleOnly.get('login-methods')).body).toEqual({ password: false, google: true });
  });

  it('needs a session', async () => {
    const stranger = new GoogleBrowser(app);

    expect((await stranger.post('google/link', { password })).status).toBe(401);
    expect((await stranger.post('google/unlink', { password })).status).toBe(401);
    expect((await stranger.get('login-methods')).status).toBe(401);
  });
});
