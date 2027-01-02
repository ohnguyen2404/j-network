import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { PasswordHasher } from '../src/auth/password-hasher.js';
import { createTestApp } from './create-test-app.js';
import { GoogleBrowser } from './google-browser.js';
import { GoogleStandIn } from './google-stand-in.js';
import { createAccount } from './log-in.js';
import { resetDatabase } from './reset-database.js';
import { emailsTo, readToken } from './test-mailbox.js';

const currentPassword = 'four random words here';
const newPassword = 'another four random words';

describe('POST /api/auth/change-password', () => {
  let app: NestExpressApplication;
  let google: GoogleStandIn;
  let browser: GoogleBrowser;
  let email: string;
  let testNumber = 0;

  const change = (body: object) => browser.post('change-password', body);
  /** Logs in on another device and returns the status. */
  const login = async (password: string) =>
    (await new GoogleBrowser(app).post('login', { email, password })).status;

  beforeAll(async () => {
    google = new GoogleStandIn();
    app = await createTestApp({ google });
  });

  beforeEach(async () => {
    await resetDatabase(app);
    // A new address for each test, so it never finds the emails of another test.
    email = `an${++testNumber}@gmail.com`;
    google.account.email = email;
    browser = new GoogleBrowser(app);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('for someone with a password', () => {
    beforeEach(async () => {
      await createAccount(app, email);
      await browser.logIn(email);
    });

    it('changes the password and tells the person by email', async () => {
      const response = await change({ currentPassword, newPassword });

      expect(response.status).toBe(204);
      expect(await login(currentPassword)).toBe(401);
      expect(await login(newPassword)).toBe(200);
      const sent = (await emailsTo(app, email)).at(-1);
      expect(sent?.subject).toBe('Your password was changed');
      expect(sent?.text).not.toContain(newPassword);
    });

    it('logs out the other devices, and gives this one a new session', async () => {
      const laptop = new GoogleBrowser(app);
      await laptop.logIn(email);

      const response = await change({ currentPassword, newPassword });

      expect(response.headers['set-cookie']?.[0]).toMatch(/^session=[\w-]{43};/);
      expect((await laptop.me()).status).toBe(401);
      expect((await browser.me()).status).toBe(200);
    });

    it.each([
      ['wrong', { currentPassword: 'a wrong password', newPassword }],
      ['missing', { newPassword }],
    ])('changes nothing when the current password is %s', async (_description, body) => {
      const response = await change(body);

      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ code: 'WRONG_PASSWORD' });
      expect(await login(currentPassword)).toBe(200);
    });

    it('refuses a new password that is too short', async () => {
      const response = await change({ currentPassword, newPassword: 'too short' });

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ details: [{ field: 'newPassword' }] });
    });

    it('cancels a reset link, but keeps the link that verifies the address', async () => {
      await browser.post('forgot-password', { email });
      const [verification, reset] = await emailsTo(app, email);

      await change({ currentPassword, newPassword });

      const late = { token: readToken(reset), password: 'a third password, typed late' };
      expect((await browser.post('reset-password', late)).status).toBe(400);
      const verified = await browser.post('verify-email', { token: readToken(verification) });
      expect(verified.status).toBe(204);
    });

    it('does not undo a reset that finishes at the same moment', async () => {
      await browser.post('forgot-password', { email });
      const token = readToken((await emailsTo(app, email)).at(-1));
      const chosenByReset = 'the password from the reset';
      const hasher = app.get(PasswordHasher);
      const verify = hasher.verify.bind(hasher);
      // The reset happens right after the current password was found to be correct.
      vi.spyOn(hasher, 'verify').mockImplementationOnce(async (...args) => {
        const isCorrect = await verify(...args);
        await browser.post('reset-password', { token, password: chosenByReset });
        return isCorrect;
      });

      const response = await change({ currentPassword, newPassword });

      expect(response.status).toBe(403);
      expect(await login(chosenByReset)).toBe(200);
    });
  });

  describe('for someone who signed up with Google', () => {
    beforeEach(async () => {
      await browser.signIn(google);
    });

    it('sets the first password, and then Google can be unlinked', async () => {
      const response = await change({ newPassword });
      expect(response.status).toBe(204);
      expect((await emailsTo(app, email)).at(-1)?.subject).toBe(
        'A password was added to your account',
      );

      const unlinked = await browser.post('google/unlink', { password: newPassword });

      expect(unlinked.status).toBe(204);
      expect((await browser.get('login-methods')).body).toEqual({ password: true, google: false });
      expect(await login(newPassword)).toBe(200);
    });

    it('also works with "forgot password", and Google stays linked', async () => {
      await browser.post('forgot-password', { email });
      const token = readToken((await emailsTo(app, email)).at(-1));

      await browser.post('reset-password', { token, password: newPassword });

      expect(await login(newPassword)).toBe(200);
      await browser.signIn(google);
      expect((await browser.get('login-methods')).body).toEqual({ password: true, google: true });
    });
  });

  it('needs a session', async () => {
    expect((await change({ currentPassword, newPassword })).status).toBe(401);
  });
});
