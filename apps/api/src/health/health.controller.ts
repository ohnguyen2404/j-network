import { setTimeout as wait } from 'node:timers/promises';

import { Controller, Get, Inject, Logger, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { DATABASE, type Database } from '../database/database.js';

export interface HealthStatus {
  status: 'ok';
}

const DATABASE_TIMEOUT_MS = 1_000;

/** Lets Docker, a load balancer or a person ask: "is the server working?" */
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /**
   * BEST PRACTICE: "live" only says that the process answers. It doesn't check the database,
   * because a tool that restarts the server when this fails can't repair a database that way.
   */
  @Get('live')
  live(): HealthStatus {
    return { status: 'ok' };
  }

  /**
   * BEST PRACTICE: "ready" checks what the server needs to do real work. While it fails with
   * status 503, a load balancer sends visitors to another copy of the server.
   */
  @Get('ready')
  async ready(): Promise<HealthStatus> {
    try {
      await this.pingDatabase(DATABASE_TIMEOUT_MS);
    } catch (error) {
      // BEST PRACTICE: write the real reason in the log and give the caller a general message.
      // Database errors can contain host names and user names that strangers should not see.
      // Drizzle wraps the error in a "Failed query" message, and the real reason is its cause.
      const reason = error instanceof Error && error.cause ? error.cause : error;
      this.logger.warn(`The database check failed: ${String(reason)}`);
      throw new ServiceUnavailableException('The database does not answer');
    }
    return { status: 'ok' };
  }

  /** Fails when the database gives no answer within the time limit. */
  private async pingDatabase(timeoutMs: number): Promise<void> {
    const timer = new AbortController();
    const timeLimit = wait(timeoutMs, undefined, { signal: timer.signal }).then(() => {
      throw new Error(`no answer after ${timeoutMs} ms`);
    });
    try {
      // The first of the two to finish decides the result.
      await Promise.race([this.db.execute(sql`select 1`), timeLimit]);
    } finally {
      timer.abort();
    }
  }
}
