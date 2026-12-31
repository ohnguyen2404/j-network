import { BadRequestException, StandardSchemaValidationPipe } from '@nestjs/common';

import type { ApiErrorDetail } from './api-error.js';

/** Thrown when a request doesn't match its schema. It carries the list of wrong fields. */
export class ValidationException extends BadRequestException {
  constructor(readonly details: ApiErrorDetail[]) {
    super('Some fields are not valid', { errorCode: 'VALIDATION_FAILED' });
  }
}

/**
 * Checks each part of a request that has a schema, before the controller runs:
 *
 *   create(@Body({ schema: createPostSchema }) body: CreatePost) {}
 *
 * BEST PRACTICE: check all input on the server, even when the web app already checks its forms.
 * Anyone can send a request without the web app, so checks in the browser only help honest users.
 *
 * BEST PRACTICE: the controller gets the result of the schema, not the original input. Text is
 * already converted to numbers, and fields the schema doesn't know are gone. A user can't add
 * "isAdmin": true to a request and hope that we save it.
 */
export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new ValidationException(
        issues.map((issue) => ({
          field: (issue.path ?? [])
            .map((part) => String(typeof part === 'object' ? part.key : part))
            .join('.'),
          message: issue.message,
        })),
      ),
  });
}
