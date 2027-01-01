import { createHash } from 'node:crypto';

import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { googleAttemptSchema } from '../src/auth/google/google-client.js';
import { createTestApp } from './create-test-app.js';
import { GoogleStandIn } from './google-stand-in.js';

describe('GET /api/auth/google', () => {
  let app: NestExpressApplication;
  let google: GoogleStandIn;

  const start = () => request(app.getHttpServer()).get('/api/auth/google');

  /** Reads the values that the server put in the cookie. */
  function readAttempt(response: request.Response) {
    const value = /^google-attempt=([\w-]+);/.exec(response.headers['set-cookie']?.[0] ?? '')?.[1];
    return googleAttemptSchema.parse(JSON.parse(Buffer.from(value!, 'base64url').toString()));
  }

  beforeEach(async () => {
    google = new GoogleStandIn();
    app = await createTestApp({ google });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  it('sends the browser to Google, and asks only for the basic profile', async () => {
    const response = await start();

    expect(response.status).toBe(302);
    const url = new URL(response.headers.location!);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'test-client-id',
      redirect_uri: 'https://j-network.test/api/auth/google/callback',
      response_type: 'code',
      scope: 'openid email profile',
    });
    expect(url.href).not.toContain('test-client-secret');
  });

  it('keeps the secret values in the browser, and shows Google only the hash of one', async () => {
    const response = await start();

    const { state, nonce, codeVerifier } = readAttempt(response);
    const { searchParams } = new URL(response.headers.location!);
    expect(searchParams.get('state')).toBe(state);
    expect(searchParams.get('nonce')).toBe(nonce);
    expect(searchParams.get('code_challenge_method')).toBe('S256');
    expect(searchParams.get('code_challenge')).toBe(
      createHash('sha256').update(codeVerifier).digest('base64url'),
    );
    expect(response.headers.location).not.toContain(codeVerifier);
  });

  it('makes new values for each try', async () => {
    const first = readAttempt(await start());
    const second = readAttempt(await start());

    expect(second.state).not.toBe(first.state);
    expect(second.nonce).not.toBe(first.nonce);
    expect(second.codeVerifier).not.toBe(first.codeVerifier);
  });

  it('sets a cookie for 10 minutes that page scripts can not read', async () => {
    const response = await start();

    expect(response.headers['set-cookie']).toEqual([
      expect.stringMatching(
        /^google-attempt=[\w-]+; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax$/,
      ),
    ]);
  });

  it('shows an error page when Google can not be reached, and recovers by itself', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    google.isOnline = false;

    const failed = await start();

    expect(failed.status).toBe(302);
    expect(failed.headers.location).toBe(
      'https://j-network.test/login?error=GOOGLE_SIGN_IN_FAILED',
    );
    google.isOnline = true;
    expect((await start()).headers.location).toContain('https://accounts.google.com/');
  });
});
