import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';

import { BackgroundModule } from '../background/background.module.js';
import { MailModule } from '../mail/mail.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { EmailVerificationService } from './email-verification.service.js';
import { OneTimeTokensService } from './one-time-tokens.service.js';
import { PasswordHasher } from './password-hasher.js';
import { PasswordResetService } from './password-reset.service.js';
import { rateLimits } from './rate-limits.js';
import { SessionCookie } from './session-cookie.js';
import { SessionGuard } from './session.guard.js';
import { SessionsService } from './sessions.service.js';

/** Everything about accounts and who is logged in. */
@Module({
  imports: [BackgroundModule, MailModule, UsersModule, ThrottlerModule.forRoot(rateLimits)],
  controllers: [AuthController],
  providers: [
    AuthService,
    EmailVerificationService,
    OneTimeTokensService,
    PasswordHasher,
    PasswordResetService,
    SessionCookie,
    SessionsService,
    // APP_GUARD switches the guard on for the endpoints of every module, not only this one.
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AuthModule {}
