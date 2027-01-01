import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';

import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { PasswordHasher } from './password-hasher.js';
import { rateLimits } from './rate-limits.js';
import { SessionCookie } from './session-cookie.js';
import { SessionGuard } from './session.guard.js';
import { SessionsService } from './sessions.service.js';

/** Everything about accounts and who is logged in. */
@Module({
  imports: [UsersModule, ThrottlerModule.forRoot(rateLimits)],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordHasher,
    SessionCookie,
    SessionsService,
    // APP_GUARD switches the guard on for the endpoints of every module, not only this one.
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AuthModule {}
