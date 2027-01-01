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

  // BEST PRACTICE: refuse changes that come from another website. The browser adds our login cookie
  // to a request by itself, so a bad website could try to post in your name while you visit it.
  // This attack is called cross-site request forgery (CSRF).
  //
  // Browsers say where a request comes from, in the headers Sec-Fetch-Site and Origin, and page
  // scripts can't change those. NestJS checks them for every method that can change something. It
  // doesn't check GET, so a GET endpoint must never change anything. Programs that are not browsers
  // send neither header and are let through: they have no cookie of a visitor to misuse.
  //
  // The cookie's SameSite=Lax setting already stops most of these requests. We keep both, so one
  // mistake is not enough to open the door. The older way, a secret "CSRF token" in every form,
  // protects just as well but needs extra code in the web app.
  app.enableCsrfProtection();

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
