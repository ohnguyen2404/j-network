import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import type { Env } from '../config/env.schema.js';
import { DATABASE, type Database } from './database.js';
import * as schema from './schema.js';

function createDatabase(config: ConfigService<Env, true>): Database {
  // BEST PRACTICE: use a pool, a small set of open connections that requests borrow and give back.
  // Opening a new connection for every request is slow, and PostgreSQL allows only about 100.
  const pool = new Pool({
    connectionString: config.get('DATABASE_URL', { infer: true }),
    max: 10,
    // BEST PRACTICE: never wait forever. If the database can't be reached, or a query hangs, the
    // request fails after a few seconds and doesn't keep a connection that others need.
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
  });

  // BEST PRACTICE: listen for errors on unused connections. When the database restarts, each open
  // connection reports an error. Without this listener, Node.js would stop the whole server.
  const logger = new Logger('Database');
  pool.on('error', (error) => logger.error('An unused database connection was lost', error.stack));

  return drizzle(pool, { schema });
}

/**
 * Gives every feature the same database object.
 *
 * TRADE-OFF: we connect Drizzle ourselves in a few lines, because the official @nestjs/drizzle
 * package is still at version 0.0.x and can change. A team could switch to it once it is stable.
 */
// @Global() means that features don't have to import this module. Use it rarely: it hides where
// something comes from. It is fine here, because almost every feature needs the database.
@Global()
@Module({
  providers: [{ provide: DATABASE, inject: [ConfigService], useFactory: createDatabase }],
  exports: [DATABASE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  // BEST PRACTICE: close the connections when the server stops. NestJS calls this after the last
  // request has finished, so no query is cut off in the middle.
  async onApplicationShutdown(): Promise<void> {
    await this.db.$client.end();
  }
}
