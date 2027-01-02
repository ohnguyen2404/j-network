import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { DATABASE, type Database, type Transaction } from '../../database/database.js';
import { linkedAccounts, users } from '../../database/schema.js';
import type { Account } from '../../users/account.js';
import { accountColumns } from '../../users/users.service.js';

/** All queries on the linked accounts table. The rules are in GoogleAccountsService. */
@Injectable()
export class LinkedAccountsService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Finds the J-Network account that a Google account opens. */
  async findByGoogleId(
    googleId: string,
    db: Database | Transaction = this.db,
  ): Promise<Account | undefined> {
    const [account] = await db
      .select(accountColumns)
      .from(linkedAccounts)
      .innerJoin(users, eq(users.id, linkedAccounts.userId))
      .where(
        and(eq(linkedAccounts.provider, 'google'), eq(linkedAccounts.providerAccountId, googleId)),
      );
    return account;
  }

  async hasGoogle(userId: string): Promise<boolean> {
    const found = await this.db
      .select({ userId: linkedAccounts.userId })
      .from(linkedAccounts)
      .where(and(eq(linkedAccounts.userId, userId), eq(linkedAccounts.provider, 'google')));
    return found.length > 0;
  }

  /** Returns false when one of the two already has a link. The rules of the table decide that. */
  async linkGoogle(
    userId: string,
    googleId: string,
    db: Database | Transaction = this.db,
  ): Promise<boolean> {
    const saved = await db
      .insert(linkedAccounts)
      .values({ userId, provider: 'google', providerAccountId: googleId })
      .onConflictDoNothing()
      .returning({ userId: linkedAccounts.userId });
    return saved.length > 0;
  }

  /** Returns false when there was nothing to unlink. */
  async unlinkGoogle(userId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(linkedAccounts)
      .where(and(eq(linkedAccounts.userId, userId), eq(linkedAccounts.provider, 'google')))
      .returning({ userId: linkedAccounts.userId });
    return deleted.length > 0;
  }
}
