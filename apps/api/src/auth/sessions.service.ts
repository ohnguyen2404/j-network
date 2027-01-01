import { createHash, randomBytes } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, lte } from 'drizzle-orm';

import { DATABASE, type Database } from '../database/database.js';
import { sessions, users } from '../database/schema.js';
import type { Account } from '../users/account.js';
import { accountColumns } from '../users/users.service.js';

/**
 * BEST PRACTICE: sessions must end by themselves. A stolen session key, or a login that someone
 * forgot on a shared computer, then doesn't work forever.
 *
 * TRADE-OFF: everyone logs in again after 30 days, even people who visit every day. A larger app
 * often moves the end forward with each visit and also sets a final limit.
 */
export const SESSION_LIFETIME_SECONDS = 30 * 24 * 60 * 60;

/**
 * Remembers who is logged in. After a login, the browser keeps a random key (the "token") and
 * sends it with every request. We look the key up in the sessions table to find the user.
 *
 * The other common way is a JWT, a signed text that says "this is user 7". The server needs no
 * table for it, but also can't end it early. With sessions, logging out is deleting a row.
 */
@Injectable()
export class SessionsService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Starts a session and returns its token. This is the only moment when we know the token. */
  async create(userId: string): Promise<string> {
    // TRADE-OFF: we remove a user's old sessions when they log in again. A larger app deletes all
    // expired sessions with a job that runs every night.
    await this.db
      .delete(sessions)
      .where(and(eq(sessions.userId, userId), lte(sessions.expiresAt, new Date())));

    // BEST PRACTICE: make keys with the random generator of the crypto module. Math.random() is
    // not made for secrets: someone who sees a few of its numbers can calculate the next ones.
    // 32 bytes have so many possible values that guessing one is hopeless.
    const token = randomBytes(32).toString('base64url');

    await this.db.insert(sessions).values({
      tokenHash: hashToken(token),
      userId,
      expiresAt: new Date(Date.now() + SESSION_LIFETIME_SECONDS * 1000),
    });
    return token;
  }

  /** Finds who a token belongs to. Returns undefined when it is unknown or has expired. */
  async findAccount(token: string): Promise<Account | undefined> {
    const [account] = await this.db
      .select(accountColumns)
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      // BEST PRACTICE: check the end time here, on the server. The browser also deletes its cookie
      // after 30 days, but someone who copied the token would simply keep it.
      .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())));
    return account;
  }

  /** Ends one session. An unknown token is fine too: then there is nothing left to end. */
  async end(token: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }

  /** Ends every session of a user, on all their devices. */
  async endAll(userId: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.userId, userId));
  }
}

/**
 * BEST PRACTICE: save only a hash of the token. Someone who reads the database, for example from
 * a lost backup, can't use the hashes to log in as our users.
 *
 * The fast SHA-256 is right here, although it is wrong for passwords. People choose passwords that
 * can be guessed, so each guess must be slow. Nobody can guess 32 random bytes, and this check
 * runs on every request, so it should be fast.
 */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}
