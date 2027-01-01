import { createHash, randomBytes } from 'node:crypto';

/**
 * Makes a random key that proves something to us: a session, or a link that we sent by email.
 *
 * BEST PRACTICE: make keys with the random generator of the crypto module. Math.random() is not
 * made for secrets: someone who sees a few of its numbers can calculate the next ones. 32 bytes
 * have so many possible values that guessing one is hopeless.
 */
export function createToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * BEST PRACTICE: save only a hash of the token. Someone who reads the database, for example from
 * a lost backup, can't use the hashes to log in as our users.
 *
 * The fast SHA-256 is right here, although it is wrong for passwords. People choose passwords that
 * can be guessed, so each guess must be slow. Nobody can guess 32 random bytes, and this check
 * runs on every request, so it should be fast.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}
