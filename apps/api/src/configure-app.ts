import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { setUpApiDocs } from './api-docs.js';
import type { Env } from './config/env.schema.js';
import { requestLogging } from './logging/request-logging.js';

/**
 * Settings that apply to the whole application.
 *
 * BEST PRACTICE: the real server and the tests both call this function. If these lines were in
 * main.ts, the tests would check an app that behaves differently from the real one.
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const isProduction = config.get('NODE_ENV', { infer: true }) === 'production';

  // This comes first, so that everything after it already has a request ID.
  app.use(requestLogging);

  // BEST PRACTICE: send security headers with every response. They tell the browser to turn on
  // protections, for example against other sites showing our pages inside a hidden frame.
  app.useSecurityHeaders({
    contentSecurityPolicy: {
      // In production, the browser must load everything over HTTPS. Your own computer has no
      // HTTPS, and Safari would then fail to load the documentation page.
      directives: isProduction ? {} : { upgradeInsecureRequests: null },
    },
  });

  // BEST PRACTICE: every API address starts with /api. The web app and the API can then share one
  // domain in production, so the browser needs no cross-origin (CORS) rules and cookies stay simple.
  app.setGlobalPrefix('api');

  // BEST PRACTICE: shut down cleanly. When the server gets a stop signal (Ctrl+C, or a deployment),
  // NestJS stops taking new requests and lets each part close what it opened.
  app.enableShutdownHooks();

  // BEST PRACTICE: show the documentation page only outside production. It is a map of every
  // endpoint, and guards (such as "must be signed in") do not protect it.
  if (!isProduction) {
    setUpApiDocs(app);
  }
}
