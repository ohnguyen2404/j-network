import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

/**
 * Starts the whole application for a test. Call app.close() when the test file is done.
 *
 * BEST PRACTICE: API tests use the real modules, the real settings function and a real database.
 * A fake database accepts any query, so it can't find a wrong column name or a missing rule.
 */
export async function createTestApp(): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}
