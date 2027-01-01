import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import { z } from 'zod';

import type { Env } from '../config/env.schema.js';

export interface Email {
  to: string;
  subject: string;
  /**
   * TRADE-OFF: our emails are plain text. Every mail program can show that, and nothing in it can be
   * misread as HTML. A larger app sends a designed HTML version too, with the text beside it.
   */
  text: string;
}

/**
 * Sends emails. Features ask this class and don't know how an email travels, so changing the mail
 * provider later means changing settings, not code.
 *
 * It speaks SMTP, the language that all mail servers share. While you develop, the server is
 * Mailpit, which shows the emails at http://localhost:8025 and delivers none of them.
 */
@Injectable()
export class MailService {
  private readonly transporter: Transporter;

  constructor(config: ConfigService<Env, true>) {
    this.transporter = createTransport(
      {
        url: config.get('SMTP_URL', { infer: true }),

        // BEST PRACTICE: in production, refuse to send over a connection that is not encrypted. Our
        // emails carry secret links. Without this line, someone between us and the mail server could
        // hide the offer to encrypt, and the library would quietly go on without it.
        requireTLS: config.get('NODE_ENV', { infer: true }) === 'production',

        // BEST PRACTICE: never wait forever for another server. The library's own limits are up to
        // 10 minutes, and by then many unsent emails could pile up.
        dnsTimeout: 5_000,
        connectionTimeout: 5_000,
        greetingTimeout: 5_000,
        socketTimeout: 10_000,
      },
      { from: { name: 'J-Network', address: config.get('MAIL_FROM', { infer: true }) } },
    );
  }

  /** Hands the email to the mail server. Throws when the server can't be reached or refuses it. */
  async send({ to, subject, text }: Email): Promise<void> {
    try {
      await this.transporter.sendMail({ to, subject, text });
    } catch (error) {
      // BEST PRACTICE: keep private data out of the logs. Mail servers like to repeat the address in
      // their answer ("550 an@example.com is unknown"). So we keep only the codes, which are enough
      // to find the problem, and on purpose don't attach the original error.
      // oxlint-disable-next-line eslint/preserve-caught-error
      throw new Error(`The email could not be sent (${describeMailError(error)})`);
    }
  }
}

/** For example "EENVELOPE, 550": the library's code, then the mail server's code if it answered. */
function describeMailError(error: unknown): string {
  const codes = mailErrorSchema.safeParse(error).data;
  return [codes?.code, codes?.responseCode].filter((code) => code !== undefined).join(', ');
}

const mailErrorSchema = z.object({
  code: z.string().optional(),
  responseCode: z.number().optional(),
});
