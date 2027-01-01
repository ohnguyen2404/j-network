import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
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

/** What Google says about the person. The names on the left are ours, so only this file knows Google's. */
const googleProfileSchema = z
  .object({
    sub: z.string().min(1).max(255),
    email: z.string(),
    email_verified: z.boolean(),
    name: z.string().optional(),
  })
  .transform((claims) => ({
    id: claims.sub,
    email: claims.email,
    emailVerified: claims.email_verified,
    name: claims.name,
  }));

export type GoogleProfile = z.infer<typeof googleProfileSchema>;

/** The person clicked "Cancel" at Google. That is a choice and not a problem. */
export class GoogleSignInCancelledException extends BadRequestException {
  constructor() {
    super('You cancelled signing in with Google.', { errorCode: 'GOOGLE_SIGN_IN_CANCELLED' });
  }
}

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
   * Checks what came back from Google and returns who the person is.
   *
   * BEST PRACTICE: believe nothing in the address, because anyone can type an address. It only brings
   * a code. Who the person is comes from Google's own server, in a signed text (the "ID token").
   *
   * The library compares the state first, then exchanges the code, and then checks that the text
   * - is signed with one of Google's keys,
   * - was made by Google ("iss") and for our app ("aud"). Otherwise another website could take the
   *   text that you gave it when you signed in there, and use it to log in here as you,
   * - is not expired ("exp"), and has the nonce of this try.
   */
  async finish(requestUrl: string, attempt: GoogleAttempt | undefined): Promise<GoogleProfile> {
    if (!attempt) {
      // It took longer than 10 minutes, or this browser never started a sign-in.
      throw this.failed({ code: 'NO_ATTEMPT' });
    }
    const configuration = await this.connect();

    // Our address comes from the settings, as in email-links.ts, and only the part after "?" from
    // the request.
    const callbackUrl = new URL(this.config.get('GOOGLE_REDIRECT_URL', { infer: true }));
    callbackUrl.search = new URL(requestUrl, callbackUrl).search;

    try {
      const tokens = await oidc.authorizationCodeGrant(configuration, callbackUrl, {
        expectedState: attempt.state,
        expectedNonce: attempt.nonce,
        pkceCodeVerifier: attempt.codeVerifier,
      });
      // Google also sends an access token, a key for asking Google for more data. We don't need it,
      // so we don't keep it: a key that isn't stored can't be stolen.
      return googleProfileSchema.parse(tokens.claims());
    } catch (error) {
      if (error instanceof oidc.AuthorizationResponseError && error.error === 'access_denied') {
        throw new GoogleSignInCancelledException();
      }
      throw this.failed(error);
    }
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
      {
        [oidc.customFetch]: this.fetch,
        timeout: 5, // seconds, for every request to Google

        // BEST PRACTICE: check the signature of the ID token. The standard allows skipping it, because
        // the text comes directly from Google over HTTPS, and the library skips it unless we ask. We
        // check it anyway, so one mistake in the connection is not enough to fool us.
        execute: [oidc.enableNonRepudiationChecks],
      },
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
