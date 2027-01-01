import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';

import { DATABASE, type Database, type Transaction } from '../database/database.js';
import { users } from '../database/schema.js';
import type { Account } from './account.js';

/**
 * BEST PRACTICE: name the columns you need, and don't load the whole row. The password hash then
 * never reaches the code that builds an answer, so it can't be sent to someone by mistake.
 */
export const accountColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  emailVerified: sql<boolean>`${users.emailVerifiedAt} is not null`,
};

/** All queries on the users table. Other features ask this class and don't write their own. */
@Injectable()
export class UsersService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /**
   * Saves a new user, or returns undefined when the email already has an account.
   *
   * BEST PRACTICE: let one database command check and save. If we first asked "is this email
   * free?" and then saved, a second sign-up could slip in between the two steps. This is called a
   * race condition. Here the unique rule of the table decides, and only one of them can win.
   */
  async create(user: typeof users.$inferInsert): Promise<Account | undefined> {
    const [account] = await this.db
      .insert(users)
      .values(user)
      .onConflictDoNothing({ target: users.email })
      .returning(accountColumns);
    return account;
  }

  async findByEmail(email: string): Promise<Account | undefined> {
    const [account] = await this.db
      .select(accountColumns)
      .from(users)
      .where(eq(users.email, email));
    return account;
  }

  /** The only query that returns the password hash. Login needs it, and nothing else does. */
  async findForLogin(
    email: string,
  ): Promise<{ account: Account; passwordHash: string } | undefined> {
    const [found] = await this.db
      .select({ account: accountColumns, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, email));
    return found;
  }

  async markEmailVerified(transaction: Transaction, userId: string): Promise<void> {
    await transaction
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.id, userId));
  }

  /**
   * Saves a password that was chosen through a link in an email. Whoever opened that link reads the
   * inbox, so the address is now verified too. An earlier verification keeps its time.
   */
  async resetPassword(
    transaction: Transaction,
    userId: string,
    passwordHash: string,
  ): Promise<Account> {
    const [account] = await transaction
      .update(users)
      .set({ passwordHash, emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` })
      .where(eq(users.id, userId))
      .returning(accountColumns);
    if (!account) {
      throw new Error('The user of this token does not exist');
    }
    return account;
  }
}
