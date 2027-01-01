import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';

import type { CustomFetch } from 'openid-client';

const ISSUER = 'https://accounts.google.com';
const KEY_ID = 'stand-in-key';

// Making a key is slow, so all tests share one.
const googleKey = generateKeyPairSync('rsa', { modulusLength: 2048 });

/** What Google remembers between showing its login page and the exchange of the code. */
interface Login {
  clientId: string | null;
  redirectUrl: string;
  nonce: string | null;
  codeChallenge: string | null;
}

/**
 * Plays the part of Google in tests. Our server calls its fetch() instead of the real one.
 *
 * BEST PRACTICE: replace another company's service at the edge, where our requests leave. All of our
 * own code and the library still run as in production, and no setting exists that could switch the
 * checks off there by mistake.
 */
export class GoogleStandIn {
  /** Set this to false to see what happens when Google can't be reached. */
  isOnline = true;

  /** The person who is logged in at Google. */
  account = { sub: 'google-1', email: 'an@gmail.com', email_verified: true, name: 'An Nguyen' };

  private readonly logins = new Map<string, Login>();

  /** Plays a person who clicks "Continue" at Google. Returns where Google sends the browser. */
  approve(authorizationUrl: string): URL {
    const { searchParams } = new URL(authorizationUrl);
    const code = randomUUID();
    const redirectUrl = searchParams.get('redirect_uri') ?? '';
    this.logins.set(code, {
      clientId: searchParams.get('client_id'),
      redirectUrl,
      nonce: searchParams.get('nonce'),
      codeChallenge: searchParams.get('code_challenge'),
    });
    return this.sendBack(redirectUrl, { state: searchParams.get('state') ?? '', code });
  }

  /** Plays a person who clicks "Cancel" at Google. */
  cancel(authorizationUrl: string): URL {
    const { searchParams } = new URL(authorizationUrl);
    return this.sendBack(searchParams.get('redirect_uri') ?? '', {
      state: searchParams.get('state') ?? '',
      error: 'access_denied',
    });
  }

  readonly fetch: CustomFetch = async (url, { body }) => {
    if (!this.isOnline) {
      throw new TypeError('fetch failed');
    }
    switch (url) {
      // The same fields as in the real document at this address.
      case `${ISSUER}/.well-known/openid-configuration`:
        return Response.json({
          issuer: ISSUER,
          authorization_endpoint: `${ISSUER}/o/oauth2/v2/auth`,
          token_endpoint: 'https://oauth2.googleapis.com/token',
          jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
          response_types_supported: ['code'],
          subject_types_supported: ['public'],
          id_token_signing_alg_values_supported: ['RS256'],
          code_challenge_methods_supported: ['plain', 'S256'],
          authorization_response_iss_parameter_supported: true,
        });
      case 'https://oauth2.googleapis.com/token':
        return this.exchangeCode(body instanceof URLSearchParams ? body : new URLSearchParams());
      case 'https://www.googleapis.com/oauth2/v3/certs':
        return Response.json({
          keys: [{ ...googleKey.publicKey.export({ format: 'jwk' }), kid: KEY_ID, alg: 'RS256' }],
        });
      default:
        throw new Error(`The stand-in for Google does not know ${url}`);
    }
  };

  private sendBack(redirectUrl: string, parameters: Record<string, string>): URL {
    const url = new URL(redirectUrl);
    url.search = new URLSearchParams({ ...parameters, iss: ISSUER }).toString();
    return url;
  }

  /** Like Google, it checks everything that we must send, and accepts each code once. */
  private exchangeCode(body: URLSearchParams): Response {
    if (body.get('client_secret') !== 'test-client-secret') {
      return Response.json({ error: 'invalid_client' }, { status: 401 });
    }

    const code = body.get('code') ?? '';
    const login = this.logins.get(code);
    this.logins.delete(code);
    const challenge = createHash('sha256')
      .update(body.get('code_verifier') ?? '')
      .digest('base64url');
    if (
      !login ||
      login.clientId !== body.get('client_id') ||
      login.redirectUrl !== body.get('redirect_uri') ||
      login.codeChallenge !== challenge
    ) {
      return Response.json({ error: 'invalid_grant' }, { status: 400 });
    }

    const now = Math.floor(Date.now() / 1000);
    return Response.json({
      access_token: 'an-access-token',
      token_type: 'Bearer',
      expires_in: 3599,
      id_token: createIdToken({
        iss: ISSUER,
        aud: login.clientId,
        nonce: login.nonce,
        iat: now,
        exp: now + 3600,
        ...this.account,
      }),
    });
  }
}

/** Writes the claims as a JWT: header, content and signature, separated by dots. */
function createIdToken(claims: object): string {
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');
  const content = `${encode({ alg: 'RS256', kid: KEY_ID, typ: 'JWT' })}.${encode(claims)}`;
  const signature = sign('sha256', Buffer.from(content), googleKey.privateKey);
  return `${content}.${signature.toString('base64url')}`;
}
