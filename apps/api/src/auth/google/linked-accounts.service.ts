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

  async linkGoogle(transaction: Transaction, userId: string, googleId: string): Promise<void> {
    await transaction
      .insert(linkedAccounts)
      .values({ userId, provider: 'google', providerAccountId: googleId });
  }
}
