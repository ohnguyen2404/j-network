import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createTestApp } from './create-test-app.js';
import { createAccount, logIn } from './log-in.js';
import { resetDatabase } from './reset-database.js';

const expiredCookie = 'session=; Path=/; Max-Age=0;';

describe('Logging out', () => {
  let app: NestExpressApplication;

  const post = (path: string, cookie = '') =>
    request(app.getHttpServer()).post(path).set('Cookie', cookie);

  /** 200 when the cookie still belongs to a session, 401 when it doesn't. */
  async function statusOf(cookie: string): Promise<number> {
    const response = await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', cookie);
    return response.status;
  }

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await createAccount(app, 'an@example.com');
    await createAccount(app, 'binh@example.com');
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /api/auth/logout ends only the session of this device', async () => {
    const phone = await logIn(app, 'an@example.com');
    const laptop = await logIn(app, 'an@example.com');

    const response = await post('/api/auth/logout', phone);

    expect(response.status).toBe(204);
    expect(response.headers['set-cookie']?.[0]).toContain(expiredCookie);
    // The old cookie is sent again here, as an attacker with a copy of it would do.
    await expect(statusOf(phone)).resolves.toBe(401);
    await expect(statusOf(laptop)).resolves.toBe(200);
  });

  it.each(['', 'session=unknown'])(
    'also deletes the cookie when there is no session (cookie "%s")',
    async (cookie) => {
      const response = await post('/api/auth/logout', cookie);

      expect(response.status).toBe(204);
      expect(response.headers['set-cookie']?.[0]).toContain(expiredCookie);
    },
  );

  it('POST /api/auth/logout-all ends every session of this person, and nobody else', async () => {
    const phone = await logIn(app, 'an@example.com');
    const laptop = await logIn(app, 'an@example.com');
    const binh = await logIn(app, 'binh@example.com');

    const response = await post('/api/auth/logout-all', phone);

    expect(response.status).toBe(204);
    expect(response.headers['set-cookie']?.[0]).toContain(expiredCookie);
    await expect(statusOf(phone)).resolves.toBe(401);
    await expect(statusOf(laptop)).resolves.toBe(401);
    await expect(statusOf(binh)).resolves.toBe(200);
  });

  it('POST /api/auth/logout-all needs a session', async () => {
    const response = await post('/api/auth/logout-all');

    expect(response.status).toBe(401);
  });
});
