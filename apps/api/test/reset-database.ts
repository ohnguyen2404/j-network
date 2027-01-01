import type { INestApplication } from '@nestjs/common';

import { BackgroundTasks } from '../src/background/background-tasks.js';
import { DATABASE, type Database } from '../src/database/database.js';
import { users } from '../src/database/schema.js';

/**
 * Deletes all data. Every other table belongs to a user, so its rows disappear together with them.
 *
 * BEST PRACTICE: each test starts with an empty database and creates what it needs. Tests that
 * use data left by another test fail as soon as someone changes their order.
 */
export async function resetDatabase(app: INestApplication): Promise<void> {
  // Work of the previous test could still be saving something.
  await app.get(BackgroundTasks).whenIdle();
  await app.get<Database>(DATABASE).delete(users);
}
