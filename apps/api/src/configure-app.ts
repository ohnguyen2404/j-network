import type { NestExpressApplication } from '@nestjs/platform-express';

/**
 * Settings that apply to the whole application.
 *
 * BEST PRACTICE: the real server and the tests both call this function. If these lines were in
 * main.ts, the tests would check an app that behaves differently from the real one.
 */
export function configureApp(app: NestExpressApplication): void {
  // BEST PRACTICE: send security headers with every response. They tell the browser to turn on
  // protections, for example against other sites showing our pages inside a hidden frame.
  app.useSecurityHeaders();

  // BEST PRACTICE: every API address starts with /api. The web app and the API can then share one
  // domain in production, so the browser needs no cross-origin (CORS) rules and cookies stay simple.
  app.setGlobalPrefix('api');

  // BEST PRACTICE: shut down cleanly. When the server gets a stop signal (Ctrl+C, or a deployment),
  // NestJS stops taking new requests and lets each part close what it opened.
  app.enableShutdownHooks();
}
