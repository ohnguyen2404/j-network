import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { BackgroundTasks } from '../background/background-tasks.js';
import type { Env } from '../config/env.schema.js';
import { DATABASE, type Database } from '../database/database.js';
import { MailService } from '../mail/mail.service.js';
import type { Account } from '../users/account.js';
import { UsersService } from '../users/users.service.js';
import { createEmailLink, LinkNotValidException } from './email-links.js';
import { OneTimeTokensService } from './one-time-tokens.service.js';

/**
 * Finds out whether an email address really belongs to the person who signed up with it.
 *
 * BEST PRACTICE: don't trust an address because someone typed it. It can have a typing mistake, or
 * belong to another person. Only someone who reads that inbox can open the link we send there.
 */
@Injectable()
export class EmailVerificationService {
  constructor(
    private readonly background: BackgroundTasks,
    private readonly config: ConfigService<Env, true>,
    @Inject(DATABASE) private readonly db: Database,
    private readonly mail: MailService,
    private readonly tokens: OneTimeTokensService,
    private readonly users: UsersService,
  ) {}

  /** Sends the link, unless the address is already verified. Doesn't wait for the mail server. */
  sendLink(account: Account): void {
    if (account.emailVerified) {
      return;
    }

    this.background.run('send the verification email', async () => {
      const token = await this.tokens.create(account.id, 'verify-email');
      if (token === undefined) {
        return;
      }

      const webUrl = this.config.get('WEB_URL', { infer: true });
      // BEST PRACTICE: don't put text from the sign-up form in this email, not even the name. We
      // don't know yet whose inbox it is, and someone could sign up with your address and a "name"
      // that is an advertisement.
      await this.mail.send({
        to: account.email,
        subject: 'Confirm your email address',
        text: [
          'Welcome to J-Network!',
          'Open this link to confirm that this is your email address. It works once, for 24 hours:',
          createEmailLink(webUrl, '/verify-email', token),
          "If you didn't create an account, don't open the link. You can delete this email.",
        ].join('\n\n'),
      });
    });
  }

  /** Marks the address as verified. Nobody has to be logged in: the token says whose it is. */
  async verify(token: string): Promise<void> {
    // BEST PRACTICE: put steps that belong together in a transaction. Either both happen or neither
    // does. Without it, a crash between the two would use up the link and verify nothing.
    await this.db.transaction(async (transaction) => {
      const userId = await this.tokens.use(transaction, token, 'verify-email');
      if (userId === undefined) {
        throw new LinkNotValidException();
      }
      await this.users.markEmailVerified(transaction, userId);
    });
  }
}
