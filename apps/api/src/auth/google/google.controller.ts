import { Controller, Get, Redirect, Res, UseFilters, UseGuards } from '@nestjs/common';
import { ApiFoundResponse, ApiOperation } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';

import { Public } from '../public.decorator.js';
import { RateLimitGuard } from '../rate-limits.js';
import { RedirectErrorsFilter } from '../redirect-errors.filter.js';
import { GoogleAttemptCookie } from './google-attempt-cookie.js';
import { GoogleClient } from './google-client.js';

@Controller('auth/google')
export class GoogleController {
  constructor(
    private readonly google: GoogleClient,
    private readonly attemptCookie: GoogleAttemptCookie,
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
}
