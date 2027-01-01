import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Redirect,
  Req,
  Res,
  UnauthorizedException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiFoundResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';

import type { Env } from '../../config/env.schema.js';
import { apiErrorSchema } from '../../errors/api-error.js';
import type { Account } from '../../users/account.js';
import { CurrentAccount } from '../current-account.decorator.js';
import { Public } from '../public.decorator.js';
import { CONFIRM_PASSWORD_LIMIT, RateLimitGuard } from '../rate-limits.js';
import { RedirectErrorsFilter, setErrorPage } from '../redirect-errors.filter.js';
import { SessionCookie } from '../session-cookie.js';
import { SessionsService } from '../sessions.service.js';
import { GoogleAccountsService } from './google-accounts.service.js';
import { GoogleAttemptCookie } from './google-attempt-cookie.js';
import { GoogleClient, type GoogleProfile } from './google-client.js';
import {
  type ConfirmPassword,
  confirmPasswordSchema,
  type GoogleUrl,
  googleUrlSchema,
} from './google.schemas.js';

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
    if (attempt?.linkTo !== undefined) {
      setErrorPage(response, '/settings');
    }
    const profile = await this.google.finish(request.originalUrl, attempt);
    if (attempt?.linkTo !== undefined) {
      await this.finishLink(request, attempt.linkTo, profile);
      return { url: new URL('/settings', this.config.get('WEB_URL', { infer: true })).href };
    }

    const account = await this.accounts.signIn(profile);

    // BEST PRACTICE: from here on it is the same as a login with a password: our own session in our
    // own cookie. Google only says who someone is. Logging out, expiry and "all devices" are our
    // job, and they work the same for everyone.
    this.sessionCookie.set(response, await this.sessions.create(account.id));
    return { url: this.config.get('WEB_URL', { infer: true }) };
  }

  /**
   * It answers with Google's address, and the web app then opens it. A redirect would not work here:
   * the web app calls this endpoint with fetch(), which can't move the page to another website.
   */
  @Post('link')
  @UseGuards(RateLimitGuard)
  @Throttle(CONFIRM_PASSWORD_LIMIT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Link a Google account. Then open the returned address.' })
  @ApiOkResponse({ description: "Google's address", standardSchema: googleUrlSchema })
  @ApiForbiddenResponse({
    description: 'WRONG_PASSWORD, or EMAIL_NOT_VERIFIED: the address here must be verified first',
    standardSchema: apiErrorSchema,
  })
  @ApiConflictResponse({
    description: 'GOOGLE_ALREADY_LINKED, or NO_PASSWORD',
    standardSchema: apiErrorSchema,
  })
  @ApiTooManyRequestsResponse({
    description: 'TOO_MANY_REQUESTS: the header Retry-After says how many seconds to wait',
    standardSchema: apiErrorSchema,
  })
  async startLink(
    @CurrentAccount() account: Account,
    @Body({ schema: confirmPasswordSchema }) { password }: ConfirmPassword,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GoogleUrl> {
    await this.accounts.prepareLink(account, password);
    const { url, attempt } = await this.google.start();
    this.attemptCookie.set(response, { ...attempt, linkTo: account.id });
    return { url };
  }

  @Post('unlink')
  @UseGuards(RateLimitGuard)
  @Throttle(CONFIRM_PASSWORD_LIMIT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Unlink the Google account' })
  @ApiNoContentResponse({ description: 'Google can no longer be used to log in' })
  @ApiForbiddenResponse({ description: 'WRONG_PASSWORD', standardSchema: apiErrorSchema })
  @ApiConflictResponse({
    description: 'NO_PASSWORD: without Google, this person could not log in any more',
    standardSchema: apiErrorSchema,
  })
  @ApiTooManyRequestsResponse({
    description: 'TOO_MANY_REQUESTS: the header Retry-After says how many seconds to wait',
    standardSchema: apiErrorSchema,
  })
  async unlink(
    @CurrentAccount() account: Account,
    @Body({ schema: confirmPasswordSchema }) { password }: ConfirmPassword,
  ): Promise<void> {
    await this.accounts.unlink(account, password);
  }

  /**
   * BEST PRACTICE: check who is logged in again after the trip to Google. It can take minutes, and on
   * a shared computer another person may have logged in since then. Google would be linked to the
   * wrong account.
   */
  private async finishLink(
    request: Request,
    userId: string,
    profile: GoogleProfile,
  ): Promise<void> {
    const token = this.sessionCookie.read(request);
    const account = token === undefined ? undefined : await this.sessions.findAccount(token);
    if (account?.id !== userId) {
      throw new UnauthorizedException('Please log in and try again', {
        errorCode: 'NOT_LOGGED_IN',
      });
    }
    await this.accounts.link(account, profile);
  }
}
