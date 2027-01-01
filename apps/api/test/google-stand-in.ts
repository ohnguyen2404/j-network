import type { CustomFetch } from 'openid-client';

const ISSUER = 'https://accounts.google.com';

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

  readonly fetch: CustomFetch = async (url) => {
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
      default:
        throw new Error(`The stand-in for Google does not know ${url}`);
    }
  };
}
