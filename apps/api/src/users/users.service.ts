import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { DATABASE, type Database, type Transaction } from '../database/database.js';
import { users } from '../database/schema.js';
import type { Account } from './account.js';
import type { Profile } from './profile.js';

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

/** Only public columns. Queries about other people use these, so an email never leaves the database. */
const profileColumns = { id: users.id, name: users.name };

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
  async create(
    user: typeof users.$inferInsert,
    db: Database | Transaction = this.db,
  ): Promise<Account | undefined> {
    const [account] = await db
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

  async findProfile(userId: string): Promise<Profile | undefined> {
    const [profile] = await this.db.select(profileColumns).from(users).where(eq(users.id, userId));
    return profile;
  }

  /** Whoever calls this must have checked that the person may change this name. */
  async rename(userId: string, name: string): Promise<Profile | undefined> {
    const [profile] = await this.db
      .update(users)
      .set({ name })
      .where(eq(users.id, userId))
      .returning(profileColumns);
    return profile;
  }

  /**
   * For the login. Only this function and the next one return the password hash. It is null when the
   * person has no password and logs in with Google.
   */
  async findForLogin(
    email: string,
  ): Promise<{ account: Account; passwordHash: string | null } | undefined> {
    const [found] = await this.db
      .select({ account: accountColumns, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, email));
    return found;
  }

  async findPasswordHash(userId: string): Promise<string | null> {
    const [found] = await this.db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, userId));
    return found?.passwordHash ?? null;
  }

  async markEmailVerified(transaction: Transaction, userId: string): Promise<void> {
    await transaction
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.id, userId));
  }

  /**
   * Gives an account that was never verified to the person who owns its email address. The password
   * goes away, because someone else may have chosen it. Returns undefined when there is no such
   * account, or when its address is already verified.
   */
  async takeOverUnverified(
    transaction: Transaction,
    { email, name }: { email: string; name: string },
  ): Promise<Account | undefined> {
    const [account] = await transaction
      .update(users)
      .set({ name, passwordHash: null, emailVerifiedAt: new Date() })
      .where(and(eq(users.email, email), isNull(users.emailVerifiedAt)))
      .returning(accountColumns);
    return account;
  }

  /**
   * Replaces a password by a new one. "oldHash" is null when there was none.
   *
   * BEST PRACTICE: change the row only if it is still as we read it. Checking a password takes a
   * moment, and a reset could finish in between. Without this condition, the change would undo the
   * reset, perhaps with a password that an attacker typed. Returns false when that happened.
   */
  async changePassword(
    transaction: Transaction,
    userId: string,
    { oldHash, newHash }: { oldHash: string | null; newHash: string },
  ): Promise<boolean> {
    const changed = await transaction
      .update(users)
      .set({ passwordHash: newHash })
      // In SQL, "= null" is never true, so an empty password needs its own question.
      .where(
        and(
          eq(users.id, userId),
          oldHash === null ? isNull(users.passwordHash) : eq(users.passwordHash, oldHash),
        ),
      )
      .returning({ id: users.id });
    return changed.length > 0;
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
