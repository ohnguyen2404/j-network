import type { ModuleMetadata } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';

import { AppModule } from '../src/app.module.js';
import { GOOGLE_FETCH } from '../src/auth/google/google-client.js';
import type { Env } from '../src/config/env.schema.js';
import { configureApp } from '../src/configure-app.js';
import { MailService } from '../src/mail/mail.service.js';
import { GoogleStandIn } from './google-stand-in.js';
import { TestMailbox } from './test-mailbox.js';

interface TestAppOptions extends Pick<ModuleMetadata, 'controllers' | 'providers'> {
  /** Shows how the app behaves in another environment, for example "production". */
  environment?: Env['NODE_ENV'];
  /** Turns the limits for login and sign-up on. Most tests log in more often than a person. */
  rateLimits?: boolean;
  /** Sends emails to Mailpit. Most tests keep them in memory and read them with emailsTo(). */
  realMail?: boolean;
  /** The stand-in for Google. Pass your own to change what "Google" answers. */
  google?: GoogleStandIn;
}

const firstTry = { totalHits: 1, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 };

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
  rateLimits = false,
  realMail = false,
  google = new GoogleStandIn(),
  ...extra
}: TestAppOptions = {}): Promise<NestExpressApplication> {
  const builder = Test.createTestingModule({ ...extra, imports: [AppModule] });
  if (!rateLimits) {
    // The guard still runs, but its counter always says "this is the first try".
    builder.overrideProvider(ThrottlerStorage).useValue({ increment: () => firstTry });
  }
  if (!realMail) {
    builder.overrideProvider(MailService).useClass(TestMailbox);
  }
  // No test may reach the real Google: it would be slow, and fail without the internet.
  builder.overrideProvider(GOOGLE_FETCH).useValue(google.fetch);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  app.get(ConfigService).set('NODE_ENV', environment);
  configureApp(app);
  await app.init();
  return app;
}
