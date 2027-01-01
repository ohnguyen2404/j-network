import { Controller, Get, Redirect, Req, Res, UseFilters, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiFoundResponse, ApiOperation } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';

import type { Env } from '../../config/env.schema.js';
import { Public } from '../public.decorator.js';
import { RateLimitGuard } from '../rate-limits.js';
import { RedirectErrorsFilter } from '../redirect-errors.filter.js';
import { SessionCookie } from '../session-cookie.js';
import { SessionsService } from '../sessions.service.js';
import { GoogleAccountsService } from './google-accounts.service.js';
import { GoogleAttemptCookie } from './google-attempt-cookie.js';
import { GoogleClient } from './google-client.js';

@Controller('auth/google')
export class GoogleController {
  constructor(
    private readonly google: GoogleClient,
    private readonly accounts: GoogleAccountsService,
    private readonly attemptCookie: GoogleAttemptCookie,
    private readonly config: ConfigService<Env, true>,
    private readonly sessionCookie: SessionCookie,
    private readonly sessions: SessionsService,
  ) {}

  /** The "Sign in with Google" button is a normal link to this address. */
  @Public()
  @Get()
  @UseGuards(RateLimitGuard)
  @SkipThrottle({ account: true })
  @UseFilters(RedirectErrorsFilter)
  @Redirect()
  @ApiOperation({
    summary: 'Go to Google to sign in. Open this address in the browser, not with "Execute".',
  })
  @ApiFoundResponse({
    description: 'To Google, or to the login page of the web app with ?error=CODE',
  })
  async start(@Res({ passthrough: true }) response: Response): Promise<{ url: string }> {
    const { url, attempt } = await this.google.start();
    this.attemptCookie.set(response, attempt);
    return { url };
  }

  /**
   * Google sends the browser back here.
   *
   * It is a GET that changes something, which we normally avoid (see logout). The standard works this
   * way, and the "state" value does the job of our usual protection against other websites.
   */
  @Public()
  @Get('callback')
  @UseGuards(RateLimitGuard)
  @SkipThrottle({ account: true })
  @UseFilters(RedirectErrorsFilter)
  @Redirect()
  @ApiOperation({ summary: 'Google sends the browser back to this address. Not for direct use.' })
  @ApiFoundResponse({ description: 'To the web app, or to its login page with ?error=CODE' })
  async finish(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ url: string }> {
    const attempt = this.attemptCookie.take(request, response);
    const profile = await this.google.finish(request.originalUrl, attempt);
    const account = await this.accounts.signIn(profile);

    // BEST PRACTICE: from here on it is the same as a login with a password: our own session in our
    // own cookie. Google only says who someone is. Logging out, expiry and "all devices" are our
    // job, and they work the same for everyone.
    this.sessionCookie.set(response, await this.sessions.create(account.id));
    return { url: this.config.get('WEB_URL', { infer: true }) };
  }
}
