import { once } from 'node:events';
import { createServer, type Server } from 'node:net';

import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Env } from '../config/env.schema.js';
import { MailService } from './mail.service.js';

const email = { to: 'an@example.com', subject: 'Hello', text: 'Hello An' };

/** These tests need a mail server that misbehaves, so they bring a very small one. */
describe('MailService, when something goes wrong', () => {
  let server: Server;
  let received: string;
  let port: number;

  function createService(environment: Env['NODE_ENV']): MailService {
    return new MailService(
      new ConfigService<Env, true>({
        NODE_ENV: environment,
        SMTP_URL: `smtp://127.0.0.1:${port}`,
        MAIL_FROM: 'no-reply@j-network.test',
      }),
    );
  }

  beforeEach(async () => {
    received = '';
    // It offers no encryption, and it knows nobody.
    server = createServer((socket) => {
      socket.write('220 ready\r\n');
      socket.on('data', (data) => {
        const command = data.toString();
        received += command;
        const isRecipient = command.startsWith('RCPT');
        socket.write(isRecipient ? '550 an@example.com is unknown\r\n' : '250 ok\r\n');
      });
      socket.on('error', () => socket.destroy());
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    port = typeof address === 'object' && address !== null ? address.port : 0;
  });

  afterEach(() => {
    server.close();
  });

  it('reports a refused email without repeating the address', async () => {
    const sending = createService('test').send(email);

    // This is the whole error: the original one, with the address in it, is not attached.
    await expect(sending).rejects.toStrictEqual(
      new Error('The email could not be sent (EENVELOPE, 550)'),
    );
  });

  it('sends nothing over an unencrypted connection in production', async () => {
    await expect(createService('production').send(email)).rejects.toThrow('could not be sent');

    expect(received).not.toContain('an@example.com');
  });

  it('reports a mail server that does not answer', async () => {
    const service = createService('test');
    server.close();
    await once(server, 'close');

    await expect(service.send(email)).rejects.toThrow('could not be sent');
  });
});
