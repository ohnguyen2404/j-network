import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { DATABASE, type Database } from '../src/database/database.js';
import { linkedAccounts, users } from '../src/database/schema.js';
import { createTestApp } from './create-test-app.js';
import { resetDatabase } from './reset-database.js';

/** These rules live in the database, so they hold even if our own code has a mistake. */
describe('The linked accounts table', () => {
  let app: NestExpressApplication;
  let db: Database;
  let an: string;
  let binh: string;

  const link = (userId: string, providerAccountId: string) =>
    db.insert(linkedAccounts).values({ userId, provider: 'google', providerAccountId });

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DATABASE);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    const saved = await db
      .insert(users)
      .values([
        { email: 'an@example.com', name: 'An', passwordHash: 'not a real hash' },
        { email: 'binh@example.com', name: 'Binh', passwordHash: 'not a real hash' },
      ])
      .returning({ id: users.id });
    an = saved[0]!.id;
    binh = saved[1]!.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('refuses to link one Google account to two people', async () => {
    await link(an, 'google-1');

    await expect(link(binh, 'google-1')).rejects.toMatchObject({
      cause: { constraint: 'linked_accounts_primary_key' },
    });
  });

  it('refuses a second Google account for the same person', async () => {
    await link(an, 'google-1');

    await expect(link(an, 'google-2')).rejects.toMatchObject({
      cause: { constraint: 'linked_accounts_user_id_provider_unique' },
    });
  });

  it('deletes the link together with its user', async () => {
    await link(an, 'google-1');

    await db.delete(users);

    await expect(db.select().from(linkedAccounts)).resolves.toHaveLength(0);
  });
});
