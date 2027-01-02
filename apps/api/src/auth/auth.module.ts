import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';

import { BackgroundModule } from '../background/background.module.js';
import { MailModule } from '../mail/mail.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { EmailVerificationService } from './email-verification.service.js';
import { GoogleAccountsService } from './google/google-accounts.service.js';
import { GoogleAttemptCookie } from './google/google-attempt-cookie.js';
import { GOOGLE_FETCH, GoogleClient } from './google/google-client.js';
import { GoogleController } from './google/google.controller.js';
import { LinkedAccountsService } from './google/linked-accounts.service.js';
import { OneTimeTokensService } from './one-time-tokens.service.js';
import { PasswordHasher } from './password-hasher.js';
import { PasswordResetService } from './password-reset.service.js';
import { PasswordsService } from './passwords.service.js';
import { rateLimits } from './rate-limits.js';
import { SecretCookies } from './secret-cookies.js';
import { SecurityEmailsService } from './security-emails.service.js';
import { SessionCookie } from './session-cookie.js';
import { SessionGuard } from './session.guard.js';
import { SessionsService } from './sessions.service.js';

/** Everything about accounts and who is logged in. */
@Module({
  imports: [BackgroundModule, MailModule, UsersModule, ThrottlerModule.forRoot(rateLimits)],
  controllers: [AuthController, GoogleController],
  providers: [
    AuthService,
    EmailVerificationService,
    GoogleAccountsService,
    GoogleAttemptCookie,
    GoogleClient,
    LinkedAccountsService,
    OneTimeTokensService,
    PasswordHasher,
    PasswordResetService,
    PasswordsService,
    SecretCookies,
    SecurityEmailsService,
    SessionCookie,
    SessionsService,
    // GoogleClient sends its requests with this function, and tests replace it with a stand-in.
    { provide: GOOGLE_FETCH, useValue: fetch },
    // APP_GUARD switches the guard on for the endpoints of every module, not only this one.
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AuthModule {}
