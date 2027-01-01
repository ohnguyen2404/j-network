import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { MailService } from '../src/mail/mail.service.js';
import { createTestApp } from './create-test-app.js';
import { createAccount, logIn } from './log-in.js';
import { resetDatabase } from './reset-database.js';
import { emailsTo, readToken } from './test-mailbox.js';

const MINUTE = 60_000;
const oldPassword = 'four random words here';
const newPassword = 'another four random words';

describe('Resetting a password', () => {
  let app: NestExpressApplication;
  let email: string;
  let testNumber = 0;

  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(`/api/auth/${path}`).send(body);
  const forgot = (address = email) => post('forgot-password', { email: address });
  const reset = (token: string, password = newPassword) =>
    post('reset-password', { token, password });
  const login = (password: string) => post('login', { email, password });
  const me = (cookie: string) =>
    request(app.getHttpServer()).get('/api/auth/me').set('Cookie', cookie);

  /** The emails after the first one, which is always the verification email from the sign-up. */
  const resetEmails = async () => (await emailsTo(app, email)).slice(1);

  /** Asks for a link and returns the token in it. */
  async function requestToken(): Promise<string> {
    await forgot();
    return readToken((await resetEmails()).at(-1));
  }

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    // A new address for each test, so it never finds the emails of another test.
    email = `an${++testNumber}@example.com`;
    await createAccount(app, email);
    await emailsTo(app, email);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('changes the password with the link from the email', async () => {
    const response = await forgot(`  ${email.toUpperCase()} `);
    expect(response.status).toBe(204);
    const [sent] = await resetEmails();
    expect(sent?.text).toContain('https://j-network.test/reset-password#token=');

    expect((await reset(readToken(sent))).status).toBe(204);

    expect((await login(oldPassword)).status).toBe(401);
    expect((await login(newPassword)).status).toBe(200);
  });

  it('ends the sessions on all devices, and nobody else is logged out', async () => {
    await createAccount(app, 'binh@example.com');
    const [phone, laptop, binh] = [
      await logIn(app, email),
      await logIn(app, email),
      await logIn(app, 'binh@example.com'),
    ];

    await reset(await requestToken());

    expect((await me(phone)).status).toBe(401);
    expect((await me(laptop)).status).toBe(401);
    expect((await me(binh)).status).toBe(200);
  });

  it('does not log the person in', async () => {
    const response = await reset(await requestToken());

    expect(response.headers).not.toHaveProperty('set-cookie');
  });

  it('answers the same for an unknown email, and sends nothing', async () => {
    const known = await forgot();
    const unknown = await forgot('nobody@example.com');

    expect(unknown.status).toBe(known.status);
    expect(unknown.text).toBe(known.text);
    await expect(emailsTo(app, 'nobody@example.com')).resolves.toHaveLength(0);
  });

  it('answers before the email is sent, so the time tells nothing either', async () => {
    let finishSending = (): void => undefined;
    const send = vi
      .spyOn(app.get(MailService), 'send')
      .mockImplementation(() => new Promise((resolve) => (finishSending = resolve)));

    const response = await forgot();

    expect(response.status).toBe(204);
    await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
    finishSending();
  });

  it('accepts a link only once, also when it arrives five times at the same moment', async () => {
    const token = await requestToken();

    const responses = await Promise.all(Array.from({ length: 5 }, () => reset(token)));

    const statuses = responses.map((response) => response.status).toSorted((a, b) => a - b);
    expect(statuses).toEqual([204, 400, 400, 400, 400]);
  });

  it('refuses a link after 30 minutes', async () => {
    const token = await requestToken();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 31 * MINUTE });

    const response = await reset(token);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'LINK_NOT_VALID' });
    expect((await login(oldPassword)).status).toBe(200);
  });

  it('refuses the link from a verification email', async () => {
    const [verification] = await emailsTo(app, email);

    const response = await reset(readToken(verification));

    expect(response.status).toBe(400);
    expect((await login(oldPassword)).status).toBe(200);
  });

  it('keeps the link when the new password is too short', async () => {
    const token = await requestToken();

    const response = await reset(token, 'too short');

    expect(response.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ field: 'password' }],
    });
    expect((await reset(token)).status).toBe(204);
  });

  it('sends at most one link a minute, and a new link replaces the old one', async () => {
    const first = await requestToken();
    await forgot();
    await expect(resetEmails()).resolves.toHaveLength(1);

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * MINUTE });
    const second = await requestToken();

    expect((await reset(first)).status).toBe(400);
    expect((await reset(second)).status).toBe(204);
  });

  it('tells the person that the password was changed', async () => {
    await reset(await requestToken());

    const sent = (await resetEmails()).at(-1);

    expect(sent?.subject).toBe('Your password was changed');
    expect(sent?.text).not.toContain(newPassword);
  });

  it('also verifies the address, because the link came from that inbox', async () => {
    await reset(await requestToken());

    const response = await login(newPassword);

    expect(response.body).toMatchObject({ email, emailVerified: true });
  });
});
