import { randomUUID } from 'node:crypto';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { MailService } from '../src/mail/mail.service.js';
import { createTestApp } from './create-test-app.js';

const MAILPIT_API = 'http://127.0.0.1:8025/api/v1';

const searchResult = z.object({ messages: z.array(z.object({ ID: z.string() })) });
const message = z.object({
  From: z.object({ Name: z.string(), Address: z.string() }),
  To: z.array(z.object({ Address: z.string() })),
  Subject: z.string(),
  Text: z.string(),
});

/** Sends a real email to the real Mailpit, and reads it back through Mailpit's own API. */
describe('Sending email', () => {
  let app: NestExpressApplication;
  // Mailpit also holds the emails of your own experiments. A new address for each run finds only
  // the email of this test.
  const to = `${randomUUID()}@example.com`;
  const search = `${MAILPIT_API}/search?query=${encodeURIComponent(`to:${to}`)}`;

  beforeAll(async () => {
    app = await createTestApp({ realMail: true });
  });

  afterAll(async () => {
    await fetch(search, { method: 'DELETE' });
    await app.close();
  });

  it('delivers an email to Mailpit', async () => {
    await app.get(MailService).send({ to, subject: 'Xin chào', text: 'Chào mừng bạn 👋' });

    const { messages } = searchResult.parse(await (await fetch(search)).json());
    expect(messages).toHaveLength(1);
    const response = await fetch(`${MAILPIT_API}/message/${messages[0]?.ID}`);
    const received = message.parse(await response.json());
    expect(received).toMatchObject({
      From: { Name: 'J-Network', Address: 'no-reply@j-network.test' },
      To: [{ Address: to }],
      Subject: 'Xin chào',
    });
    expect(received.Text.trim()).toBe('Chào mừng bạn 👋');
  });
});
