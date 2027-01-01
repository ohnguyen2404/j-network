import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { DATABASE, type Database } from '../src/database/database.js';
import { users } from '../src/database/schema.js';
import { createTestApp } from './create-test-app.js';
import { resetDatabase } from './reset-database.js';

const an = { email: 'an@example.com', name: 'An', passwordHash: 'not a real hash' };

/** These rules live in the database, so they hold even if our own code has a mistake. */
describe('The users table', () => {
  let app: NestExpressApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DATABASE);
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('gives each user an ID and the time of creation', async () => {
    const [user] = await db.insert(users).values(an).returning();

    expect(user).toMatchObject({ ...an, createdAt: expect.any(Date) });
    // The "7" at this place is the version of the UUID.
    expect(user?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/);
  });

  it('refuses a second user with the same email', async () => {
    await db.insert(users).values(an);

    await expect(db.insert(users).values(an)).rejects.toMatchObject({
      cause: { constraint: 'users_email_unique' },
    });
  });

  it('refuses an email with capital letters', async () => {
    await expect(db.insert(users).values({ ...an, email: 'An@example.com' })).rejects.toMatchObject(
      { cause: { constraint: 'users_email_lowercase' } },
    );
  });
});
