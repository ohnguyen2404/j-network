import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { BackgroundTasks } from '../background/background-tasks.js';
import type { Env } from '../config/env.schema.js';
import { MailService } from '../mail/mail.service.js';
import type { Account } from '../users/account.js';

/**
 * BEST PRACTICE: tell people when the ways to get into their account change. If it wasn't them, this
 * email is how they find out. It goes to the address, because an attacker may control the session.
 */
@Injectable()
export class SecurityEmailsService {
  constructor(
    private readonly background: BackgroundTasks,
    private readonly config: ConfigService<Env, true>,
    private readonly mail: MailService,
  ) {}

  googleLinked(account: Account): void {
    this.send(account, 'A Google account was linked', [
      'You can now log in to J-Network with the Google account that was just linked.',
      "If it wasn't you, choose a new password now. Then log in and unlink Google in your settings:",
      this.forgotPasswordUrl,
    ]);
  }

  googleUnlinked(account: Account): void {
    this.send(account, 'Your Google account was unlinked', [
      'You can no longer log in to J-Network with Google. Your password still works.',
      "If it wasn't you, choose a new password now:",
      this.forgotPasswordUrl,
    ]);
  }

  private send(account: Account, subject: string, paragraphs: string[]): void {
    this.background.run('send a security email', () =>
      this.mail.send({ to: account.email, subject, text: paragraphs.join('\n\n') }),
    );
  }

  private get forgotPasswordUrl(): string {
    return new URL('/forgot-password', this.config.get('WEB_URL', { infer: true })).href;
  }
}
