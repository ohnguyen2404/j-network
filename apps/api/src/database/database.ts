import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';

import type * as schema from './schema.js';

/** The type of the database object that features use for their queries. */
export type Database = NodePgDatabase<typeof schema> & { $client: Pool };

/** What db.transaction() passes to its function. Queries sent through it succeed or fail together. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/**
 * The name under which NestJS keeps the database object. A class asks for it like this:
 *
 *   constructor(@Inject(DATABASE) private readonly db: Database) {}
 *
 * This is "dependency injection". Like useContext() in React, the class doesn't create the value,
 * it receives it from outside, so a test can pass in a different one.
 */
export const DATABASE = Symbol('DATABASE');
