import { Module } from '@nestjs/common';

import { PasswordHasher } from './password-hasher.js';

/** Everything about accounts and who is logged in. */
@Module({
  providers: [PasswordHasher],
})
export class AuthModule {}
