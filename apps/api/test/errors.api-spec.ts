import { Body, Controller, Get, Logger, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { Public } from '../src/auth/public.decorator.js';
import { createTestApp } from './create-test-app.js';

const profileSchema = z.object({
  name: z.string().min(1),
  address: z.object({ city: z.string() }),
});

/** Exists only in this test, to cause errors that the real endpoints don't have yet. */
@Public()
@Controller('test-errors')
class TestErrorsController {
  @Post('profile')
  saveProfile(@Body({ schema: profileSchema }) body: z.infer<typeof profileSchema>): unknown {
    return body;
  }

  @Get('bug')
  bug(): never {
    throw new Error('secret detail about our server');
  }
}

describe('Errors', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [TestErrorsController] });
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists every wrong field of a body, also inside other objects', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/test-errors/profile')
      .send({ name: '', address: {} });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      code: 'VALIDATION_FAILED',
      message: 'Some fields are not valid',
      details: [
        { field: 'name', message: expect.any(String) },
        { field: 'address.city', message: expect.any(String) },
      ],
      requestId: expect.any(String),
    });
  });

  it('removes fields that the schema does not know', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/test-errors/profile')
      .send({ name: 'An', address: { city: 'Hue' }, isAdmin: true });

    expect(response.body).toEqual({ name: 'An', address: { city: 'Hue' } });
  });

  it.each(['abc', '99', '5001', ''])('rejects timeoutMs=%s on a real endpoint', async (value) => {
    const response = await request(app.getHttpServer())
      .get('/api/health/ready')
      .query({ timeoutMs: value });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ field: 'timeoutMs' }],
    });
  });

  it('uses the same shape for an address that does not exist', async () => {
    const response = await request(app.getHttpServer()).get('/api/nothing-here');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Cannot GET /api/nothing-here',
      details: [],
      requestId: expect.any(String),
    });
  });

  it('uses the same shape for a body that is not JSON', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/test-errors/profile')
      .set('Content-Type', 'application/json')
      .send('{ broken');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST', details: [] });
  });

  it('uses the same shape for a body that is too large', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/test-errors/profile')
      .send({ name: 'x'.repeat(200_000) });

    expect(response.status).toBe(413);
    expect(response.body).toMatchObject({ statusCode: 413, code: 'PAYLOAD_TOO_LARGE' });
  });

  it('keeps an unexpected error private, but writes it in the log', async () => {
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

    const response = await request(app.getHttpServer()).get('/api/test-errors/bug');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal Server Error',
      details: [],
      requestId: expect.any(String),
    });
    expect(logError).toHaveBeenCalledWith(
      'Unexpected error',
      expect.stringContaining('secret detail about our server'),
    );
    logError.mockRestore();
  });
});
