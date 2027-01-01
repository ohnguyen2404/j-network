import { BadGatewayException, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as oidc from 'openid-client';
import { z } from 'zod';

import type { Env } from '../../config/env.schema.js';

const GOOGLE = new URL('https://accounts.google.com');

/** The function that sends our requests to Google. Tests put a stand-in for Google here. */
export const GOOGLE_FETCH = Symbol('GOOGLE_FETCH');

/** The secret values of one try to sign in. We need them again when the person comes back. */
export const googleAttemptSchema = z.object({
  state: z.string(),
  nonce: z.string(),
  codeVerifier: z.string(),
});

export type GoogleAttempt = z.infer<typeof googleAttemptSchema>;

/** One error for everything that goes wrong between us and Google. The log has the reason. */
export class GoogleSignInFailedException extends BadGatewayException {
  constructor() {
    super('Signing in with Google did not work. Please try again.', {
      errorCode: 'GOOGLE_SIGN_IN_FAILED',
    });
  }
}

/**
 * Talks to Google. It knows how the sign-in works, and nothing about our accounts.
 *
 * The standard is called OpenID Connect, and it is built on OAuth 2.0:
 * 1. We send the browser to Google, where the person logs in. We never see their Google password.
 * 2. Google sends the browser back to us with a code.
 * 3. Our server exchanges the code, directly with Google, for a signed text that says who it is.
 *
 * BEST PRACTICE: use a tested library for this, here "openid-client", which is certified by the
 * group that writes the standard. There are many small checks, and sign-in still works when one is
 * missing, so nobody notices the mistake until someone attacks it.
 */
@Injectable()
export class GoogleClient {
  private readonly logger = new Logger(GoogleClient.name);
  private configuration: Promise<oidc.Configuration> | undefined;

  constructor(
    private readonly config: ConfigService<Env, true>,
    @Inject(GOOGLE_FETCH) private readonly fetch: oidc.CustomFetch,
  ) {}

  /** Returns Google's address for the browser, and the values to remember until it comes back. */
  async start(): Promise<{ url: string; attempt: GoogleAttempt }> {
    const configuration = await this.connect();

    // BEST PRACTICE: make three new random values for each try. Each one stops another attack:
    // - state comes back in the address. It proves that this browser started the sign-in. Otherwise
    //   a bad website could send you back to us with the attacker's code, and you would be logged
    //   in to the attacker's account without noticing.
    // - nonce comes back inside the signed text. It proves that the text was made for this try and
    //   isn't an old one that somebody copied.
    // - codeVerifier never leaves our server and this browser. Google gets only its hash now, and
    //   the value itself when we exchange the code. Someone who steals the code from the address
    //   can't use it without the value. This is called PKCE ("pixy").
    const attempt = {
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      codeVerifier: oidc.randomPKCECodeVerifier(),
    };

    const url = oidc.buildAuthorizationUrl(configuration, {
      redirect_uri: this.config.get('GOOGLE_REDIRECT_URL', { infer: true }),

      // BEST PRACTICE: ask only for what we need: who it is, the email and the name. People trust a
      // short list more, a stolen database holds less, and Google doesn't need to review our app.
      scope: 'openid email profile',

      state: attempt.state,
      nonce: attempt.nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(attempt.codeVerifier),
      code_challenge_method: 'S256',

      // Always show the list of Google accounts. Otherwise Google may pick one by itself, which is
      // wrong for people with two accounts, and on a shared computer.
      prompt: 'select_account',
    });
    return { url: url.href, attempt };
  }

  /**
   * Reads Google's description of its own service: the addresses to use and where its keys are.
   *
   * BEST PRACTICE: do this at the first sign-in, not when the server starts. If Google had a problem
   * during a deployment, our server couldn't start, and login with a password would stop too.
   */
  private async connect(): Promise<oidc.Configuration> {
    // The promise is kept, so many sign-ins at the same moment ask Google only once.
    this.configuration ??= oidc.discovery(
      GOOGLE,
      this.config.get('GOOGLE_CLIENT_ID', { infer: true }),
      this.config.get('GOOGLE_CLIENT_SECRET', { infer: true }),
      undefined,
      { [oidc.customFetch]: this.fetch, timeout: 5 }, // seconds, for every request to Google
    );
    try {
      return await this.configuration;
    } catch (error) {
      // Forget the failure. Otherwise every later sign-in would get the same old error.
      this.configuration = undefined;
      throw this.failed(error);
    }
  }

  /**
   * Writes the reason in the log and returns the error for the visitor.
   *
   * BEST PRACTICE: log only the codes. The full error can contain Google's whole answer, with the
   * person's email and keys that work. "invalid_client", for example, means a wrong client secret.
   */
  private failed(error: unknown): GoogleSignInFailedException {
    const { code, error: reason } = googleErrorSchema.safeParse(error).data ?? {};
    this.logger.warn('Google sign-in failed', { code, reason });
    return new GoogleSignInFailedException();
  }
}

const googleErrorSchema = z.object({
  code: z.string().optional().catch(undefined),
  error: z.string().optional().catch(undefined),
});
