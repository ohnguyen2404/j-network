import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';

import { ApiExceptionFilter } from './api-exception.filter.js';
import { createValidationPipe } from './validation.js';

/**
 * BEST PRACTICE: switch these on once, for every endpoint. If each controller had to remember them,
 * the one that forgets would be the one with the security problem.
 */
@Module({
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class ErrorsModule {}
