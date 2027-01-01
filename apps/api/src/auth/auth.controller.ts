import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';

import { apiErrorSchema } from '../errors/api-error.js';
import { type Account, accountSchema } from '../users/account.js';
import {
  type ChangePassword,
  changePasswordSchema,
  type ForgotPassword,
  forgotPasswordSchema,
  type Login,
  type LoginMethods,
  loginMethodsSchema,
  loginSchema,
  type ResetPassword,
  resetPasswordSchema,
  type SignUp,
  signUpSchema,
  type VerifyEmail,
  verifyEmailSchema,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';
import { CurrentAccount } from './current-account.decorator.js';
import { EmailVerificationService } from './email-verification.service.js';
import { PasswordResetService } from './password-reset.service.js';
import { PasswordsService } from './passwords.service.js';
import { Public } from './public.decorator.js';
import {
  CONFIRM_PASSWORD_LIMIT,
  EMAIL_LIMIT,
  FORGOT_PASSWORD_LIMIT,
  RateLimitGuard,
  SIGN_UP_LIMIT,
} from './rate-limits.js';
import { SessionCookie } from './session-cookie.js';
import { SessionsService } from './sessions.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly emailVerification: EmailVerificationService,
    private readonly passwordReset: PasswordResetService,
    private readonly passwords: PasswordsService,
    private readonly sessionCookie: SessionCookie,
    private readonly sessions: SessionsService,
  ) {}

  @Public()
  @Post('sign-up')
  @UseGuards(RateLimitGuard)
  @Throttle(SIGN_UP_LIMIT)
  @SkipThrottle({ account: true })
  @ApiOperation({ summary: 'Create an account with email and password' })
  @ApiCreatedResponse({ description: 'The new account', standardSchema: accountSchema })
  @ApiConflictResponse({
    description: 'EMAIL_ALREADY_USED: this email already has an account',
    standardSchema: apiErrorSchema,
  })
  @ApiTooManyRequestsResponse({
    description: 'TOO_MANY_REQUESTS: the header Retry-After says how many seconds to wait',
    standardSchema: apiErrorSchema,
  })
  async signUp(@Body({ schema: signUpSchema }) body: SignUp): Promise<Account> {
    return this.auth.signUp(body);
  }

  /**
   * It is public because people often open the email on another device than the one where they signed
   * up. The token is the proof, so a login would add nothing.
   */
  @Public()
  @Post('verify-email')
  @UseGuards(RateLimitGuard)
  @SkipThrottle({ account: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Confirm an email address with the token from the email' })
  @ApiNoContentResponse({ description: 'The address is verified' })
  @ApiBadRequestResponse({
    description: 'LINK_NOT_VALID: the token is wrong, too old or already used',
    standardSchema: apiErrorSchema,
  })
  @ApiTooManyRequestsResponse({
    description: 'TOO_MANY_REQUESTS: the header Retry-After says how many seconds to wait',
    standardSchema: apiErrorSchema,
  })
  async verifyEmail(@Body({ schema: verifyEmailSchema }) { token }: VerifyEmail): Promise<void> {
    await this.emailVerification.verify(token);
  }

  @Post('resend-verification')
  @UseGuards(RateLimitGuard)
  @Throttle(EMAIL_LIMIT)
  @SkipThrottle({ account: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Send the verification email again, at most once a minute',
  })
  @ApiNoContentResponse({
    description: 'An email is on its way, unless the address is already verified',
  })
  @ApiTooManyRequestsResponse({
    description: 'TOO_MANY_REQUESTS: the header Retry-After says how many seconds to wait',
    standardSchema: apiErrorSchema,
  })
  resendVerification(@CurrentAccount() account: Account): void {
    this.emailVerification.sendLink(account);
  }

  @Public()
  @Post('forgot-password')
  @UseGuards(RateLimitGuard)
  @Throttle(FORGOT_PASSWORD_LIMIT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Send an email with a link to choose a new password' })
  @ApiNoContentResponse({
    description: 'The same answer for every email, also when it has no account',
  })
  @ApiTooManyRequestsResponse({
    description: 'TOO_MANY_REQUESTS: the header Retry-After says how many seconds to wait',
    standardSchema: apiErrorSchema,
  })
  forgotPassword(@Body({ schema: forgotPasswordSchema }) body: ForgotPassword): void {
    this.passwordReset.sendLink(body);
  }

  @Public()
  @Post('reset-password')
  @UseGuards(RateLimitGuard)
  @SkipThrottle({ account: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Choose a new password with the token from the email. Logs out all devices.',
  })
  @ApiNoContentResponse({ description: 'The password is changed. Now log in with it.' })
  @ApiBadRequestResponse({
    description: 'LINK_NOT_VALID: the token is wrong, too old or already used',
    standardSchema: apiErrorSchema,
  })
  @ApiTooManyRequestsResponse({
    description: 'TOO_MANY_REQUESTS: the header Retry-After says how many seconds to wait',
    standardSchema: apiErrorSchema,
  })
  async resetPassword(@Body({ schema: resetPasswordSchema }) body: ResetPassword): Promise<void> {
    await this.passwordReset.reset(body);
  }

  @Post('change-password')
  @UseGuards(RateLimitGuard)
  @Throttle(CONFIRM_PASSWORD_LIMIT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Change the password, or set the first one. Logs out all other devices.',
    description: 'Leave out "currentPassword" only if the account has no password yet.',
  })
  @ApiNoContentResponse({ description: 'The password is changed. The session cookie is new.' })
  @ApiForbiddenResponse({
    description: 'WRONG_PASSWORD: the current password is wrong or missing',
    standardSchema: apiErrorSchema,
  })
  @ApiTooManyRequestsResponse({
    description: 'TOO_MANY_REQUESTS: the header Retry-After says how many seconds to wait',
    standardSchema: apiErrorSchema,
  })
  async changePassword(
    @CurrentAccount() account: Account,
    @Body({ schema: changePasswordSchema }) body: ChangePassword,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    this.sessionCookie.set(response, await this.passwords.change(account, body));
  }

  @Public()
  @Post('login')
  @UseGuards(RateLimitGuard)
  // NestJS answers a POST with 201 "Created" unless we say something else.
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in. The answer sets the session cookie.' })
  @ApiOkResponse({
    description: 'The account that is now logged in',
    standardSchema: accountSchema,
  })
  @ApiUnauthorizedResponse({
    description: 'WRONG_EMAIL_OR_PASSWORD: it does not say which of the two',
    standardSchema: apiErrorSchema,
  })
  @ApiTooManyRequestsResponse({
    description: 'TOO_MANY_REQUESTS: the header Retry-After says how many seconds to wait',
    standardSchema: apiErrorSchema,
  })
  async login(
    @Body({ schema: loginSchema }) body: Login,
    // "passthrough" lets us set the cookie here while NestJS still sends the answer.
    @Res({ passthrough: true }) response: Response,
  ): Promise<Account> {
    const { account, token } = await this.auth.login(body);
    // The token goes only into the cookie. In the body, page scripts could read it.
    this.sessionCookie.set(response, token);
    return account;
  }

  /**
   * BEST PRACTICE: end the session on the server, and don't only delete the cookie. Someone who
   * copied the token earlier could go on using it if our table still had the session.
   *
   * It is public because logging out must always work. With a session that has already expired,
   * the guard would answer "please log in first" and the old cookie would stay in the browser.
   */
  @Public()
  // A POST, not a GET: browsers may open GET addresses by themselves, for example to load a page
  // early, and other websites can cause them with a simple image. A GET must never change anything.
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Log out on this device' })
  @ApiNoContentResponse({ description: 'This device is logged out' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = this.sessionCookie.read(request);
    if (token !== undefined) {
      await this.sessions.end(token);
    }
    this.sessionCookie.clear(response);
  }

  /**
   * BEST PRACTICE: give people a way to end every session. It is what they need after losing a
   * phone, or when they think that someone else is using their account.
   */
  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Log out on all devices, including this one' })
  @ApiNoContentResponse({ description: 'All devices are logged out' })
  @ApiUnauthorizedResponse({
    description: 'NOT_LOGGED_IN: there is no session, or it has ended',
    standardSchema: apiErrorSchema,
  })
  async logoutAll(
    @CurrentAccount() account: Account,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.sessions.endAll(account.id);
    this.sessionCookie.clear(response);
  }

  /** The web app asks this when it opens, because it can't read the session cookie itself. */
  @Get('me')
  // BEST PRACTICE: forbid saving private answers. Otherwise the browser could show the account of
  // the last person from its memory, after they logged out on a shared computer.
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Who am I? Returns the account that is logged in.' })
  @ApiOkResponse({ description: 'The account that is logged in', standardSchema: accountSchema })
  @ApiUnauthorizedResponse({
    description: 'NOT_LOGGED_IN: there is no session, or it has ended',
    standardSchema: apiErrorSchema,
  })
  me(@CurrentAccount() account: Account): Account {
    return account;
  }

  @Get('login-methods')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'How can I log in? With a password, with Google, or both.' })
  @ApiOkResponse({ description: 'The ways that work now', standardSchema: loginMethodsSchema })
  @ApiUnauthorizedResponse({
    description: 'NOT_LOGGED_IN: there is no session, or it has ended',
    standardSchema: apiErrorSchema,
  })
  async loginMethods(@CurrentAccount() account: Account): Promise<LoginMethods> {
    return this.auth.findLoginMethods(account.id);
  }
}
