import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { GoogleClient } from '../src/auth/google/google-client.js';
import { createTestApp } from './create-test-app.js';
import { GoogleBrowser } from './google-browser.js';
import { GoogleStandIn } from './google-stand-in.js';
import { resetDatabase } from './reset-database.js';

const failedUrl = 'https://j-network.test/login?error=GOOGLE_SIGN_IN_FAILED';

describe('GET /api/auth/google/callback', () => {
  const google = new GoogleStandIn();
  let app: NestExpressApplication;
  let browser: GoogleBrowser;
  let warn: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    app = await createTestApp({ google });
  });

  beforeEach(async () => {
    await resetDatabase(app);
    browser = new GoogleBrowser(app);
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    google.isOnline = true;
  });

  afterAll(async () => {
    await app.close();
  });

  it('finds out who the person is, and sends them to the web app', async () => {
    const finish = vi.spyOn(app.get(GoogleClient), 'finish');

    const response = await browser.comeBack(google.approve(await browser.start()));

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('https://j-network.test');
    expect(finish.mock.settledResults).toEqual([
      {
        type: 'fulfilled',
        value: { id: 'google-1', email: 'an@gmail.com', emailVerified: true, name: 'An Nguyen' },
      },
    ]);
  });

  it('deletes the cookie with the secret values, also when it fails', async () => {
    const response = await browser.comeBack(
      new URL('https://j-network.test/api/auth/google/callback'),
    );

    expect(response.headers.location).toBe(failedUrl);
    expect(response.headers['set-cookie']?.[0]).toContain('google-attempt=; Path=/; Max-Age=0;');
  });

  it('refuses a visitor whose browser did not start the sign-in', async () => {
    const attackersUrl = google.approve(await browser.start());
    const victim = new GoogleBrowser(app);

    const withoutCookie = await victim.comeBack(attackersUrl);
    await victim.start();
    const withOtherState = await victim.comeBack(attackersUrl);

    expect(withoutCookie.headers.location).toBe(failedUrl);
    expect(withOtherState.headers.location).toBe(failedUrl);
  });

  it('accepts each return only once', async () => {
    const callbackUrl = google.approve(await browser.start());
    await browser.comeBack(callbackUrl);

    const again = await browser.comeBack(callbackUrl);

    expect(again.headers.location).toBe(failedUrl);
  });

  it('tells the web app when the person cancelled, and logs no problem', async () => {
    const response = await browser.comeBack(google.cancel(await browser.start()));

    expect(response.headers.location).toBe(
      'https://j-network.test/login?error=GOOGLE_SIGN_IN_CANCELLED',
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs why Google refused a code, but not the code', async () => {
    const callbackUrl = google.approve(await browser.start());
    callbackUrl.searchParams.set('code', 'an-invented-code');

    const response = await browser.comeBack(callbackUrl);

    expect(response.headers.location).toBe(failedUrl);
    expect(warn).toHaveBeenCalledExactlyOnceWith('Google sign-in failed', {
      code: 'OAUTH_RESPONSE_BODY_ERROR',
      reason: 'invalid_grant',
    });
  });

  it('fails cleanly when Google can not be reached', async () => {
    const callbackUrl = google.approve(await browser.start());
    google.isOnline = false;

    const response = await browser.comeBack(callbackUrl);

    expect(response.headers.location).toBe(failedUrl);
  });
});
