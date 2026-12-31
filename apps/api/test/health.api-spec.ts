import type { NestExpressApplication } from '@nestjs/platform-express';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DATABASE, type Database } from '../src/database/database.js';
import { createTestApp } from './create-test-app.js';

describe('Health check', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health/live says that the server is alive', async () => {
    const response = await request(app.getHttpServer()).get('/api/health/live');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('GET /api/health/ready says that the real database answers', async () => {
    const response = await request(app.getHttpServer()).get('/api/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('sends the security headers', async () => {
    const response = await request(app.getHttpServer()).get('/api/health/live');

    expect(response.headers).toMatchObject({ 'x-content-type-options': 'nosniff' });
    expect(response.headers).not.toHaveProperty('x-powered-by');
  });

  it('uses the test database, never the development one', async () => {
    const db = app.get<Database>(DATABASE);

    const result = await db.execute(sql`select current_database() as name`);

    expect(result.rows).toEqual([{ name: expect.stringMatching(/_test$/) }]);
  });
});
