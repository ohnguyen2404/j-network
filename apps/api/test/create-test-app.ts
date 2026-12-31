import type { ModuleMetadata } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

/**
 * Starts the whole application for a test. Call app.close() when the test file is done.
 * "extra" adds things that only this test needs, such as a controller that always fails.
 *
 * BEST PRACTICE: API tests use the real modules, the real settings function and a real database.
 * A fake database accepts any query, so it can't find a wrong column name or a missing rule.
 */
export async function createTestApp(
  extra: Pick<ModuleMetadata, 'controllers' | 'providers'> = {},
): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ ...extra, imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}
