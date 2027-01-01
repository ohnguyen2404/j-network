import { createHmac } from 'node:crypto';

import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { DATABASE, type Database } from '../src/database/database.js';
import { sessions, users } from '../src/database/schema.js';
import { createTestApp } from './create-test-app.js';
import { GoogleBrowser } from './google-browser.js';
import {
  attackersKey,
  createIdToken,
  encode,
  GoogleStandIn,
  newGoogleKey,
} from './google-stand-in.js';
import { resetDatabase } from './reset-database.js';

const MINUTE = 60_000;
const homeUrl = 'https://j-network.test';
const failedUrl = `${homeUrl}/login?error=GOOGLE_SIGN_IN_FAILED`;

type Claims = Record<string, unknown>;

/**
 * Attacks on the sign-in, and mistakes by Google. A sign-in that works proves little: it also works
 * when a check is missing. Only a forged response shows that the check is there.
 */
describe('Forged and expired responses from Google', () => {
  let app: NestExpressApplication;
  let db: Database;
  let google: GoogleStandIn;
  let browser: GoogleBrowser;
  let warn: ReturnType<typeof vi.spyOn>;

  async function expectNobodyGotIn(): Promise<void> {
    await expect(db.select().from(users)).resolves.toHaveLength(0);
    await expect(db.select().from(sessions)).resolves.toHaveLength(0);
  }

  beforeAll(async () => {
    google = new GoogleStandIn();
    app = await createTestApp({ google });
    db = app.get<Database>(DATABASE);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    browser = new GoogleBrowser(app);
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    google.forge = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each<[string, (claims: Claims) => string | undefined]>([
    ['signed with a key that is not from Google', (claims) => createIdToken(claims, attackersKey)],
    [
      'changed after it was signed',
      (claims) => {
        const [header, , signature] = createIdToken(claims).split('.');
        return `${header}.${encode({ ...claims, sub: 'someone-else' })}.${signature}`;
      },
    ],
    [
      'without a signature, which the header calls fine',
      (claims) => `${encode({ alg: 'none' })}.${encode(claims)}.`,
    ],
    [
      // Everyone knows the public key. An old, careless library would use it here as a password.
      'signed with the public key, as if it were a shared secret',
      (claims) => {
        const content = `${encode({ alg: 'HS256', kid: google.key.id })}.${encode(claims)}`;
        const publicKey = google.key.publicKey.export({ format: 'pem', type: 'spki' });
        return `${content}.${createHmac('sha256', publicKey).update(content).digest('base64url')}`;
      },
    ],
    [
      'that has expired',
      (claims) => createIdToken({ ...claims, exp: Math.floor(Date.now() / 1000) - 60 }),
    ],
    ['made for another app', (claims) => createIdToken({ ...claims, aud: 'another-app' })],
    ['from another company', (claims) => createIdToken({ ...claims, iss: 'https://evil.test' })],
    ['from another sign-in', (claims) => createIdToken({ ...claims, nonce: 'another-nonce' })],
    ['without a nonce', (claims) => createIdToken({ ...claims, nonce: undefined })],
    ['without the permanent ID', (claims) => createIdToken({ ...claims, sub: undefined })],
    ['without an email', (claims) => createIdToken({ ...claims, email: undefined })],
    ['that is missing', () => undefined],
  ])('refuses an ID token %s', async (_description, forge) => {
    google.forge = forge;

    const response = await browser.signIn(google);

    expect(response.headers.location).toBe(failedUrl);
    await expectNobodyGotIn();
  });

  it('writes no private data in the log when it refuses one', async () => {
    google.forge = (claims) => createIdToken(claims, attackersKey);

    await browser.signIn(google);

    expect(warn).toHaveBeenCalledOnce();
    const logged = JSON.stringify(warn.mock.calls);
    for (const text of [google.account.email, google.account.name, 'an-access-token', 'eyJ']) {
      expect(logged).not.toContain(text);
    }
  });

  it('refuses a stolen code in the browser of the thief', async () => {
    const victimsUrl = google.approve(await browser.start());
    const thief = new GoogleBrowser(app);
    const thiefsUrl = google.approve(await thief.start());

    // The thief has a valid state of their own, but not the victim's codeVerifier.
    thiefsUrl.searchParams.set('code', victimsUrl.searchParams.get('code')!);
    const response = await thief.comeBack(thiefsUrl);

    expect(response.headers.location).toBe(failedUrl);
    await expectNobodyGotIn();
  });

  it.each(['state', 'iss', 'code'])('refuses a return without "%s"', async (name) => {
    const callbackUrl = google.approve(await browser.start());
    callbackUrl.searchParams.delete(name);

    const response = await browser.comeBack(callbackUrl);

    expect(response.headers.location).toBe(failedUrl);
    await expectNobodyGotIn();
  });

  it('refuses a cookie that someone changed', async () => {
    const callbackUrl = google.approve(await browser.start());

    for (const value of ['', 'not-json', encode({ state: 1 }), encode([])]) {
      // oxlint-disable-next-line no-await-in-loop -- one browser, one step after another
      const response = await new GoogleBrowser(app).comeBack(
        callbackUrl,
        `google-attempt=${value}`,
      );
      expect(response.headers.location).toBe(failedUrl);
    }
    await expectNobodyGotIn();
  });

  it('works again right after a failure', async () => {
    google.forge = () => undefined;
    await browser.signIn(google);
    google.forge = undefined;

    const response = await browser.signIn(google);

    expect(response.headers.location).toBe(homeUrl);
  });

  it('accepts the new key when Google replaces its keys, without a restart', async () => {
    await browser.signIn(google);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 10 * MINUTE });
    google.key = newGoogleKey;

    const response = await browser.signIn(google);

    expect(response.headers.location).toBe(homeUrl);
  });
});

describe('Google sign-in in production', () => {
  it('uses only cookies that are protected by HTTPS and the "__Host-" name', async () => {
    const google = new GoogleStandIn();
    const app = await createTestApp({ environment: 'production', google });
    await resetDatabase(app);
    const browser = new GoogleBrowser(app);

    const started = await browser.get('google');
    const [attempt = ''] = started.headers['set-cookie'] ?? [];
    const finished = await browser.comeBack(
      google.approve(started.headers.location ?? ''),
      attempt.split(';')[0],
    );

    expect(attempt).toMatch(/^__Host-google-attempt=.+; HttpOnly; Secure; SameSite=Lax$/);
    expect(finished.headers.location).toBe(homeUrl);
    expect(finished.headers['set-cookie']).toContainEqual(
      expect.stringMatching(/^__Host-session=.+; HttpOnly; Secure; SameSite=Lax$/),
    );
    await app.close();
  });
});
