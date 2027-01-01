import { Module } from '@nestjs/common';

import { UsersService } from './users.service.js';

@Module({
  providers: [UsersService],
  // Only what is exported can be used by other modules.
  exports: [UsersService],
})
export class UsersModule {}
