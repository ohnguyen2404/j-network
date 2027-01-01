import { Controller, Get, Logger, Param } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DrizzleQueryError } from 'drizzle-orm/errors';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { Public } from '../src/auth/public.decorator.js';
import { apiErrorSchema } from '../src/errors/api-error.js';
import { AppLogger } from '../src/logging/app-logger.js';
import { createTestApp } from './create-test-app.js';

/** Exists only in this test. */
@Public()
@Controller('test-logs')
class TestLogsController {
  private readonly logger = new Logger(TestLogsController.name);

  @Get('reset/:code')
  async reset(@Param('code') code: string): Promise<string> {
    await Promise.resolve();
    this.logger.log('Resetting', { userId: 7, password: 'hunter2', user: { email: 'a@b.test' } });
    return code.length.toString();
  }

  @Get('query')
  query(): never {
    throw new DrizzleQueryError('select $1', ['private value'], new Error('connection lost'));
  }
}

describe('Logs', () => {
  let app: NestExpressApplication;
  let output = '';

  /** Reads what the logger wrote, one JSON object for each line. */
  function logLines(): Record<string, unknown>[] {
    return output
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => z.record(z.string(), z.unknown()).parse(JSON.parse(line)));
  }

  beforeAll(async () => {
    app = await createTestApp({ controllers: [TestLogsController] });
    app.useLogger(new AppLogger('production'));
    const capture = (text: string | Uint8Array): boolean => {
      output += String(text);
      return true;
    };
    vi.spyOn(process.stdout, 'write').mockImplementation(capture);
    vi.spyOn(process.stderr, 'write').mockImplementation(capture);
  });

  beforeEach(() => {
    output = '';
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  it('puts the ID from the response header on every line of the request', async () => {
    const response = await request(app.getHttpServer()).get('/api/test-logs/reset/abc');
    await vi.waitFor(() => expect(logLines()).toHaveLength(2));

    const requestId = response.headers['x-request-id'];
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(logLines()).toMatchObject([
      { message: 'Resetting', userId: 7, requestId },
      {
        message: 'Request finished',
        method: 'GET',
        route: '/api/test-logs/reset/:code',
        statusCode: 200,
        completed: true,
        requestId,
      },
    ]);
  });

  it('gives each request its own ID and ignores an ID from the caller', async () => {
    const send = () =>
      request(app.getHttpServer()).get('/api/health/live').set('X-Request-Id', 'from-the-caller');
    const responses = await Promise.all([send(), send(), send()]);

    const ids = responses.map((response) => response.headers['x-request-id']);
    expect(new Set(ids).size).toBe(3);
    expect(ids).not.toContain('from-the-caller');
  });

  it('writes no private data from the address, the query or the log fields', async () => {
    await request(app.getHttpServer()).get('/api/test-logs/reset/secret-code?search=private-text');
    await request(app.getHttpServer()).get('/api/unknown/secret-code');
    await vi.waitFor(() => expect(logLines()).toHaveLength(3));

    for (const text of ['secret-code', 'private-text', 'hunter2', 'a@b.test']) {
      expect(output).not.toContain(text);
    }
  });

  it('logs the reason of a failed query, but not its values', async () => {
    const response = await request(app.getHttpServer()).get('/api/test-logs/query');
    await vi.waitFor(() => expect(logLines()).toHaveLength(2));

    expect(output).toContain('connection lost');
    expect(output).not.toContain('private value');
    expect(logLines()[0]).toMatchObject({
      level: 'error',
      message: 'Unexpected error',
      context: 'ApiExceptionFilter',
      requestId: apiErrorSchema.parse(response.body).requestId,
    });
  });

  it('puts the request ID in errors, also when the body can not be read', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send('{ broken');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ requestId: response.headers['x-request-id'] });
  });
});
