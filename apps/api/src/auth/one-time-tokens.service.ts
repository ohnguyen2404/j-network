import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, lte } from 'drizzle-orm';

import { DATABASE, type Database, type Transaction } from '../database/database.js';
import { oneTimeTokens } from '../database/schema.js';
import { createToken, hashToken } from './secret-token.js';

const MINUTE = 60_000;

/**
 * What a link is for, and how long it works.
 *
 * BEST PRACTICE: links in emails must expire. An old email stays in the inbox for years, and anyone
 * who gets into that inbox later could still use it.
 */
const LIFETIME = {
  'verify-email': 24 * 60 * MINUTE,
  // Much shorter, because this link gives full control of the account.
  'reset-password': 30 * MINUTE,
};

export type TokenPurpose = keyof typeof LIFETIME;

/** The secret keys inside the links that we send by email. Each key works once. */
@Injectable()
export class OneTimeTokensService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /**
   * Makes a new token. An earlier one for the same purpose stops working, so only the newest email
   * counts.
   *
   * BEST PRACTICE: make at most one a minute for each person, whoever asks. Otherwise someone could
   * fill another person's inbox through us. Returns undefined when the last one is too fresh: that
   * email is still on its way.
   */
  async create(userId: string, purpose: TokenPurpose): Promise<string | undefined> {
    const now = Date.now();
    const token = createToken();
    const values = {
      tokenHash: hashToken(token),
      createdAt: new Date(now),
      expiresAt: new Date(now + LIFETIME[purpose]),
    };

    // One command checks the minute and saves, so two requests at the same moment can't both win.
    const saved = await this.db
      .insert(oneTimeTokens)
      .values({ userId, purpose, ...values })
      .onConflictDoUpdate({
        target: [oneTimeTokens.userId, oneTimeTokens.purpose],
        set: values,
        setWhere: lte(oneTimeTokens.createdAt, new Date(now - MINUTE)),
      })
      .returning({ userId: oneTimeTokens.userId });
    return saved.length > 0 ? token : undefined;
  }

  /**
   * Uses a token up. Returns whose it was, or undefined when it is unknown, expired, already used or
   * made for something else.
   *
   * BEST PRACTICE: check and delete in one command. If we first looked the token up and deleted it
   * afterwards, two requests at the same moment could both use it.
   *
   * It needs a transaction, so that the token comes back if the step after it fails.
   */
  async use(
    transaction: Transaction,
    token: string,
    purpose: TokenPurpose,
  ): Promise<string | undefined> {
    const [used] = await transaction
      .delete(oneTimeTokens)
      .where(
        and(
          eq(oneTimeTokens.tokenHash, hashToken(token)),
          eq(oneTimeTokens.purpose, purpose),
          gt(oneTimeTokens.expiresAt, new Date()),
        ),
      )
      .returning({ userId: oneTimeTokens.userId });
    return used?.userId;
  }

  /** Makes the links that we sent to this user stop working: all of them, or those for one purpose. */
  async cancel(transaction: Transaction, userId: string, purpose?: TokenPurpose): Promise<void> {
    await transaction
      .delete(oneTimeTokens)
      .where(
        and(
          eq(oneTimeTokens.userId, userId),
          purpose === undefined ? undefined : eq(oneTimeTokens.purpose, purpose),
        ),
      );
  }
}
