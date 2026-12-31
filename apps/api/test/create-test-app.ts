import type { ModuleMetadata } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';

import { AppModule } from '../src/app.module.js';
import type { Env } from '../src/config/env.schema.js';
import { configureApp } from '../src/configure-app.js';

interface TestAppOptions extends Pick<ModuleMetadata, 'controllers' | 'providers'> {
  /** Shows how the app behaves in another environment, for example "production". */
  environment?: Env['NODE_ENV'];
}

/**
 * Starts the whole application for a test. Call app.close() when the test file is done.
 * "controllers" and "providers" add things that only this test needs, such as a controller that
 * always fails.
 *
 * BEST PRACTICE: API tests use the real modules, the real settings function and a real database.
 * A fake database accepts any query, so it can't find a wrong column name or a missing rule.
 */
export async function createTestApp({
  environment = 'test',
  ...extra
}: TestAppOptions = {}): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ ...extra, imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  app.get(ConfigService).set('NODE_ENV', environment);
  configureApp(app);
  await app.init();
  return app;
}
