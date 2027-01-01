import type { INestApplication } from '@nestjs/common';

import { BackgroundTasks } from '../src/background/background-tasks.js';
import { type Email, MailService } from '../src/mail/mail.service.js';

/** Takes the place of MailService in tests. It keeps the emails, so a test can read them. */
export class TestMailbox {
  readonly emails: Email[] = [];

  async send(email: Email): Promise<void> {
    this.emails.push(email);
  }
}

/** Returns the emails that were sent to an address, oldest first. */
export async function emailsTo(app: INestApplication, address: string): Promise<Email[]> {
  // Emails are sent in the background, so the answer of a request can arrive before its email.
  await app.get(BackgroundTasks).whenIdle();
  const mailbox = app.get<unknown>(MailService);
  return mailbox instanceof TestMailbox
    ? mailbox.emails.filter((email) => email.to === address)
    : [];
}

/** Opens the link in an email like the web app will do, and returns the token in it. */
export function readToken(email: Email | undefined): string {
  const link = /https?:\S+/.exec(email?.text ?? '')?.[0];
  const token = link && new URLSearchParams(new URL(link).hash.slice(1)).get('token');
  if (!token) {
    throw new Error('There is no email, or it has no link with a token');
  }
  return token;
}
