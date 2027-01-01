import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { SESSION_LIFETIME_SECONDS, SessionsService } from '../src/auth/sessions.service.js';
import { DATABASE, type Database } from '../src/database/database.js';
import { sessions, users } from '../src/database/schema.js';
import { UsersService } from '../src/users/users.service.js';
import { createTestApp } from './create-test-app.js';
import { resetDatabase } from './reset-database.js';

/** Talks to the service directly, because no endpoint shows what is saved in the table. */
describe('SessionsService', () => {
  let app: NestExpressApplication;
  let db: Database;
  let service: SessionsService;
  let userId: string;

  const savedSessions = () => db.select().from(sessions);

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DATABASE);
    service = app.get(SessionsService);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    const account = await app
      .get(UsersService)
      .create({ email: 'an@example.com', name: 'An', passwordHash: 'not a real hash' });
    userId = account!.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('finds the user of a session, without the password hash', async () => {
    const token = await service.create(userId);

    await expect(service.findAccount(token)).resolves.toEqual({
      id: userId,
      email: 'an@example.com',
      name: 'An',
      emailVerified: false,
    });
  });

  it('gives each session its own long token and saves only a hash of it', async () => {
    const first = await service.create(userId);
    const second = await service.create(userId);

    expect(first).toHaveLength(43); // 32 bytes, written as text
    expect(first).not.toBe(second);
    const saved = await savedSessions();
    expect(saved).toHaveLength(2);
    expect(JSON.stringify(saved)).not.toContain(first);
  });

  it('does not accept an unknown token, or the hash from the database', async () => {
    await service.create(userId);
    const [saved] = await savedSessions();

    await expect(service.findAccount('unknown')).resolves.toBeUndefined();
    await expect(service.findAccount(saved!.tokenHash)).resolves.toBeUndefined();
  });

  it('ends a session after 30 days', async () => {
    const token = await service.create(userId);
    const [saved] = await savedSessions();
    const lifetime = saved!.expiresAt.getTime() - Date.now();
    expect(lifetime / 1000).toBeCloseTo(SESSION_LIFETIME_SECONDS, -2);

    // The test can't wait 30 days, so it moves the end of the session into the past.
    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });

    await expect(service.findAccount(token)).resolves.toBeUndefined();
  });

  it('removes expired sessions when the user logs in again', async () => {
    await service.create(userId);
    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });

    const token = await service.create(userId);

    await expect(savedSessions()).resolves.toHaveLength(1);
    await expect(service.findAccount(token)).resolves.toBeDefined();
  });

  it('deletes the sessions together with their user', async () => {
    await service.create(userId);

    await db.delete(users);

    await expect(savedSessions()).resolves.toHaveLength(0);
  });
});
