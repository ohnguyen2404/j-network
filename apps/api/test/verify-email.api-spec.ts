import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { DATABASE, type Database } from '../src/database/database.js';
import { oneTimeTokens, users } from '../src/database/schema.js';
import { MailService } from '../src/mail/mail.service.js';
import { createTestApp } from './create-test-app.js';
import { createAccount, logIn } from './log-in.js';
import { resetDatabase } from './reset-database.js';
import { emailsTo, readToken } from './test-mailbox.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('Verifying an email address', () => {
  let app: NestExpressApplication;
  let email: string;
  let testNumber = 0;

  const post = (path: string, body: object = {}) =>
    request(app.getHttpServer()).post(`/api/auth/${path}`).send(body);
  const verify = (token: string) => post('verify-email', { token });
  const resend = (cookie: string) => post('resend-verification').set('Cookie', cookie);
  const me = async () => {
    const cookie = await logIn(app, email);
    return request(app.getHttpServer()).get('/api/auth/me').set('Cookie', cookie);
  };

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    // A new address for each test, so it never finds the emails of another test.
    email = `an${++testNumber}@example.com`;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('sends a link at sign-up, and the link verifies the address', async () => {
    await createAccount(app, email);
    expect((await me()).body).toMatchObject({ email, emailVerified: false });

    const [sent] = await emailsTo(app, email);
    expect(sent?.text).toContain('https://j-network.test/verify-email#token=');
    const response = await verify(readToken(sent));

    expect(response.status).toBe(204);
    expect((await me()).body).toMatchObject({ email, emailVerified: true });
  });

  it('accepts a link only once, also when it arrives five times at the same moment', async () => {
    await createAccount(app, email);
    const token = readToken((await emailsTo(app, email))[0]);

    const responses = await Promise.all(Array.from({ length: 5 }, () => verify(token)));

    const statuses = responses.map((response) => response.status).toSorted((a, b) => a - b);
    expect(statuses).toEqual([204, 400, 400, 400, 400]);
  });

  it('refuses a link after 24 hours', async () => {
    await createAccount(app, email);
    const token = readToken((await emailsTo(app, email))[0]);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 24 * HOUR + MINUTE });

    const response = await verify(token);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'LINK_NOT_VALID' });
    vi.useRealTimers();
    expect((await me()).body).toMatchObject({ emailVerified: false });
  });

  it('refuses an invented token', async () => {
    const response = await verify('invented');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'LINK_NOT_VALID' });
  });

  it('saves a hash of the token, not the token', async () => {
    await createAccount(app, email);
    const token = readToken((await emailsTo(app, email))[0]);

    const saved = await app.get<Database>(DATABASE).select().from(oneTimeTokens);

    expect(saved).toHaveLength(1);
    expect(JSON.stringify(saved)).not.toContain(token);
  });

  it('gives the token back when the step after it fails', async () => {
    await createAccount(app, email);
    const token = readToken((await emailsTo(app, email))[0]);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const db = app.get<Database>(DATABASE);
    // While this rule exists, the database refuses to save the verification.
    await db.execute(
      'alter table users add constraint test_rule check (email_verified_at is null)',
    );
    try {
      expect((await verify(token)).status).toBe(500);
    } finally {
      await db.execute('alter table users drop constraint test_rule');
    }

    expect((await verify(token)).status).toBe(204);
  });

  it('sends a new link on request, and the old one stops working', async () => {
    await createAccount(app, email);
    await emailsTo(app, email);
    const cookie = await logIn(app, email);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * MINUTE });

    const response = await resend(cookie);

    expect(response.status).toBe(204);
    const sent = await emailsTo(app, email);
    expect(sent).toHaveLength(2);
    expect((await verify(readToken(sent[0]))).status).toBe(400);
    expect((await verify(readToken(sent[1]))).status).toBe(204);
  });

  it('sends at most one email a minute', async () => {
    await createAccount(app, email);
    await emailsTo(app, email);
    const cookie = await logIn(app, email);

    await Promise.all([resend(cookie), resend(cookie), resend(cookie)]);

    await expect(emailsTo(app, email)).resolves.toHaveLength(1);
  });

  it('sends nothing when the address is already verified', async () => {
    await createAccount(app, email);
    await verify(readToken((await emailsTo(app, email))[0]));
    const cookie = await logIn(app, email);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * MINUTE });

    const response = await resend(cookie);

    expect(response.status).toBe(204);
    await expect(emailsTo(app, email)).resolves.toHaveLength(1);
  });

  it('only sends a new link to someone who is logged in', async () => {
    const response = await post('resend-verification');

    expect(response.status).toBe(401);
  });

  it('does not repeat the name from the sign-up form', async () => {
    const name = 'Win a prize at evil.test';
    await post('sign-up', { email, password: 'four random words here', name });

    const [sent] = await emailsTo(app, email);

    expect(JSON.stringify(sent)).not.toContain('evil.test');
  });

  it('still creates the account when the mail server is down', async () => {
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.spyOn(app.get(MailService), 'send').mockRejectedValue(new Error('no connection'));

    const response = await post('sign-up', {
      email,
      password: 'four random words here',
      name: 'An',
    });

    expect(response.status).toBe(201);
    await emailsTo(app, email);
    await expect(app.get<Database>(DATABASE).select().from(users)).resolves.toHaveLength(1);
    expect(logError).toHaveBeenCalledWith(
      'Failed: send the verification email',
      expect.stringContaining('no connection'),
    );
  });
});
