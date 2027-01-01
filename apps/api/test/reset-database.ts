import type { INestApplication } from '@nestjs/common';

import { DATABASE, type Database } from '../src/database/database.js';
import { users } from '../src/database/schema.js';

/**
 * Deletes all data. Every other table belongs to a user, so its rows disappear together with them.
 *
 * BEST PRACTICE: each test starts with an empty database and creates what it needs. Tests that
 * use data left by another test fail as soon as someone changes their order.
 */
export async function resetDatabase(app: INestApplication): Promise<void> {
  await app.get<Database>(DATABASE).delete(users);
}
