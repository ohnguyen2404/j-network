import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { BackgroundTasks } from '../background/background-tasks.js';
import type { Env } from '../config/env.schema.js';
import { DATABASE, type Database } from '../database/database.js';
import { MailService } from '../mail/mail.service.js';
import { UsersService } from '../users/users.service.js';
import type { ForgotPassword, ResetPassword } from './auth.schemas.js';
import { createEmailLink, LinkNotValidException } from './email-links.js';
import { OneTimeTokensService } from './one-time-tokens.service.js';
import { PasswordHasher } from './password-hasher.js';
import { SessionsService } from './sessions.service.js';

/**
 * Lets people choose a new password when they forgot the old one. It follows the advice of OWASP:
 * https://cheatsheetseries.owasp.org (Forgot Password).
 */
@Injectable()
export class PasswordResetService {
  constructor(
    private readonly background: BackgroundTasks,
    private readonly config: ConfigService<Env, true>,
    @Inject(DATABASE) private readonly db: Database,
    private readonly mail: MailService,
    private readonly passwordHasher: PasswordHasher,
    private readonly sessions: SessionsService,
    private readonly tokens: OneTimeTokensService,
    private readonly users: UsersService,
  ) {}

  /**
   * Sends a link to choose a new password, if the email has an account.
   *
   * BEST PRACTICE: give the same answer, equally fast, whether the account exists or not. Otherwise
   * this form tells strangers who uses J-Network. That is why even the search for the account
   * happens in the background: the caller can't see or measure what it finds.
   */
  sendLink({ email }: ForgotPassword): void {
    this.background.run('send the password reset email', async () => {
      const account = await this.users.findByEmail(email);
      const token = account && (await this.tokens.create(account.id, 'reset-password'));
      if (token === undefined) {
        return;
      }

      await this.mail.send({
        to: email,
        subject: 'Choose a new password',
        text: [
          'Someone asked for a new password for your J-Network account.',
          'Open this link to choose one. It works once, for 30 minutes:',
          createEmailLink(this.webUrl, '/reset-password', token),
          "If it wasn't you, delete this email. Your password stays the same.",
        ].join('\n\n'),
      });
    });
  }

  /**
   * Saves the new password.
   *
   * BEST PRACTICE: don't log the person in here. They go through the normal login, so every check
   * that we add there, such as a second step, also protects an account after a reset.
   */
  async reset({ token, password }: ResetPassword): Promise<void> {
    // The slow hash comes first, so the transaction doesn't keep a database connection waiting.
    const passwordHash = await this.passwordHasher.hash(password);

    const account = await this.db.transaction(async (transaction) => {
      const userId = await this.tokens.use(transaction, token, 'reset-password');
      if (userId === undefined) {
        throw new LinkNotValidException();
      }

      // BEST PRACTICE: end every session when the password is reset. People often do this because
      // someone else got in, and a new password alone would leave that person logged in.
      //
      // TRADE-OFF: a login with the old password in the same few milliseconds can still start a
      // session. A larger app locks the user's row during a login, so the two must take turns.
      await this.sessions.endAll(userId, transaction);
      return this.users.resetPassword(transaction, userId, passwordHash);
    });

    // BEST PRACTICE: tell people when their password has changed. If it wasn't them, this email is
    // how they find out.
    this.background.run('send the password changed email', () =>
      this.mail.send({
        to: account.email,
        subject: 'Your password was changed',
        text: [
          'The password of your J-Network account was changed, and all devices were logged out.',
          "If it wasn't you, choose a new password now:",
          new URL('/forgot-password', this.webUrl).href,
        ].join('\n\n'),
      }),
    );
  }

  private get webUrl(): string {
    return this.config.get('WEB_URL', { infer: true });
  }
}
