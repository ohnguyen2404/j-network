import { Body, Controller, Get, Header, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';

import { apiErrorSchema } from '../errors/api-error.js';
import { type Account, accountSchema } from '../users/account.js';
import { type Login, loginSchema, type SignUp, signUpSchema } from './auth.schemas.js';
import { AuthService } from './auth.service.js';
import { CurrentAccount } from './current-account.decorator.js';
import { Public } from './public.decorator.js';
import { SessionCookie } from './session-cookie.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessionCookie: SessionCookie,
  ) {}

  @Public()
  @Post('sign-up')
  @ApiOperation({ summary: 'Create an account with email and password' })
  @ApiCreatedResponse({ description: 'The new account', standardSchema: accountSchema })
  @ApiConflictResponse({
    description: 'EMAIL_ALREADY_USED: this email already has an account',
    standardSchema: apiErrorSchema,
  })
  async signUp(@Body({ schema: signUpSchema }) body: SignUp): Promise<Account> {
    return this.auth.signUp(body);
  }

  @Public()
  @Post('login')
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
}
