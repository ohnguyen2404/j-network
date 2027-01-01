import { setTimeout as wait } from 'node:timers/promises';

import {
  Controller,
  Get,
  Inject,
  Logger,
  Query,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse } from '@nestjs/swagger';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { Public } from '../auth/public.decorator.js';
import { DATABASE, type Database } from '../database/database.js';
import { apiErrorSchema } from '../errors/api-error.js';

const healthStatusSchema = z.object({ status: z.literal('ok') });
type HealthStatus = z.infer<typeof healthStatusSchema>;

/**
 * How long the caller is ready to wait for the database. Text in an address, such as
 * "?timeoutMs=500", is always a string, so z.coerce turns it into a number first.
 *
 * BEST PRACTICE: set a highest value for every number a caller can choose. Without one, a stranger
 * could ask for very long waits and keep our database connections busy.
 */
const readyQuerySchema = z.object({
  timeoutMs: z.coerce.number().int().min(100).max(5_000).default(1_000),
});
type ReadyQuery = z.infer<typeof readyQuerySchema>;

/** Lets Docker, a load balancer or a person ask: "is the server working?" They have no account. */
@Public()
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /**
   * BEST PRACTICE: "live" only says that the process answers. It doesn't check the database,
   * because a tool that restarts the server when this fails can't repair a database that way.
   */
  @Get('live')
  @ApiOperation({ summary: 'Is the server running?' })
  @ApiOkResponse({ description: 'The server is running', standardSchema: healthStatusSchema })
  live(): HealthStatus {
    return { status: 'ok' };
  }

  /**
   * BEST PRACTICE: "ready" checks what the server needs to do real work. While it fails with
   * status 503, a load balancer sends visitors to another copy of the server.
   */
  @Get('ready')
  @ApiOperation({ summary: 'Can the server do its work, including the database?' })
  @ApiOkResponse({ description: 'The database answers', standardSchema: healthStatusSchema })
  @ApiServiceUnavailableResponse({
    description: 'The database does not answer',
    standardSchema: apiErrorSchema,
  })
  async ready(@Query({ schema: readyQuerySchema }) query: ReadyQuery): Promise<HealthStatus> {
    try {
      await this.pingDatabase(query.timeoutMs);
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
