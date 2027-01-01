import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';

import type { Env } from '../config/env.schema.js';
import { getErrorCode } from '../errors/api-exception.filter.js';

/**
 * For endpoints that people open in the browser's address bar, such as the way to Google and back.
 * Our normal error is JSON, and here a person would see that raw text. So we send them to a page of
 * the web app, with the error's code in the address, and the page shows a proper message.
 *
 * BEST PRACTICE: put only a fixed code in the address, never a message. If the page showed any text
 * from its address, a stranger could make a link to our real website that says "call this number".
 *
 * Unexpected errors are not caught here. They go to ApiExceptionFilter, which writes them in the log.
 */
@Catch(HttpException)
export class RedirectErrorsFilter implements ExceptionFilter<HttpException> {
  constructor(private readonly config: ConfigService<Env, true>) {}

  catch(exception: HttpException, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const page = new URL(readErrorPage(response), this.config.get('WEB_URL', { infer: true }));
    page.searchParams.set('error', getErrorCode(exception));
    response.redirect(page.href);
  }
}

/** Errors go to the login page, unless the endpoint chose another one, for someone logged in. */
export function setErrorPage(response: Response, page: '/settings'): void {
  response.locals.errorPage = page;
}

function readErrorPage(response: Response): string {
  const page: unknown = response.locals.errorPage;
  return typeof page === 'string' ? page : '/login';
}
