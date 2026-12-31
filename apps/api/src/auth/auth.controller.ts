import { Body, Controller, Post } from '@nestjs/common';
import { ApiConflictResponse, ApiCreatedResponse, ApiOperation } from '@nestjs/swagger';

import { apiErrorSchema } from '../errors/api-error.js';
import { type Account, accountSchema } from '../users/account.js';
import { type SignUp, signUpSchema } from './auth.schemas.js';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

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
}
