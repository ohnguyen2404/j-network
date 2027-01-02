import { ConflictException, ForbiddenException, Inject, Injectable } from '@nestjs/common';

import { DATABASE, type Database } from '../database/database.js';
import type { Account } from '../users/account.js';
import { UsersService } from '../users/users.service.js';
import type { ChangePassword } from './auth.schemas.js';
import { OneTimeTokensService } from './one-time-tokens.service.js';
import { PasswordHasher } from './password-hasher.js';
import { SecurityEmailsService } from './security-emails.service.js';
import { SessionsService } from './sessions.service.js';

class WrongPasswordException extends ForbiddenException {
  constructor() {
    // Not 401: that means "log in first", and the web app would show the login page.
    super('The password is wrong', { errorCode: 'WRONG_PASSWORD' });
  }
}

/** What people do with their password while they are logged in. */
@Injectable()
export class PasswordsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly passwordHasher: PasswordHasher,
    private readonly securityEmails: SecurityEmailsService,
    private readonly sessions: SessionsService,
    private readonly tokens: OneTimeTokensService,
    private readonly users: UsersService,
  ) {}

  /**
   * Makes sure that the person who is logged in also knows the password.
   *
   * BEST PRACTICE: ask for the password again before a change that decides who can get in. Someone who
   * finds an open laptop has the session, but not the password. Without this question, they could
   * link their own Google account in a minute and come back whenever they like.
   */
  async confirm(userId: string, password: string): Promise<void> {
    const passwordHash = await this.users.findPasswordHash(userId);
    if (passwordHash === null) {
      throw new ConflictException('Your account has no password yet. Please choose one first.', {
        errorCode: 'NO_PASSWORD',
      });
    }
    if (!(await this.passwordHasher.verify(passwordHash, password))) {
      throw new WrongPasswordException();
    }
  }

  /**
   * Changes the password, or sets the first one for someone who signed up with Google. Returns the
   * token of a new session for this device.
   *
   * TRADE-OFF: for the first password, being logged in is enough, because there is no old password to
   * ask for. A larger app sends the person to Google once more to be sure. We send an email instead.
   */
  async change(
    account: Account,
    { currentPassword = '', newPassword }: ChangePassword,
  ): Promise<string> {
    const oldHash = await this.users.findPasswordHash(account.id);
    if (oldHash !== null && !(await this.passwordHasher.verify(oldHash, currentPassword))) {
      throw new WrongPasswordException();
    }
    const newHash = await this.passwordHasher.hash(newPassword);

    await this.db.transaction(async (transaction) => {
      if (!(await this.users.changePassword(transaction, account.id, { oldHash, newHash }))) {
        // Another request changed it a moment ago, so what we checked is no longer the password.
        throw new WrongPasswordException();
      }
      // BEST PRACTICE: a new password closes every other way in: the sessions on all devices, and a
      // reset link that is still in an inbox.
      await this.sessions.endAll(account.id, transaction);
      await this.tokens.cancel(transaction, account.id, 'reset-password');
    });

    if (oldHash === null) {
      this.securityEmails.passwordAdded(account);
    } else {
      this.securityEmails.passwordChanged(account);
    }
    // This device stays logged in, but with a new key. If someone had copied the old one, it is
    // useless now.
    return this.sessions.create(account.id);
  }
}
