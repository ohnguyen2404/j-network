import { STATUS_CODES } from 'node:http';

import { type ArgumentsHost, Catch, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';

import { getRequestId } from '../logging/request-context.js';
import type { ApiError } from './api-error.js';
import { describeError } from './describe-error.js';
import { ValidationException } from './validation.js';

/**
 * Turns everything that goes wrong during a request into an ApiError.
 *
 * It is like an error boundary in React: one place catches what the code below it throws, so
 * controllers and services can simply throw and don't need their own try/catch.
 */
@Catch()
export class ApiExceptionFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  override catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    // Part of the answer has already left, so its status can't change any more.
    // The class we extend closes such a connection safely.
    if (response.headersSent) {
      // oxlint-disable-next-line promise/valid-params -- this is NestJS's catch(), not a promise's
      super.catch(exception, host);
      return;
    }

    const error = toApiError(exception);

    // A 4xx error is a mistake in the request, and normal. An unexpected error is a bug of ours.
    if (error.code === 'INTERNAL_SERVER_ERROR') {
      this.logger.error('Unexpected error', describeError(exception));
    }

    response.status(error.statusCode).json(error);
  }
}

function toApiError(exception: unknown): ApiError {
  const requestId = getRequestId() ?? 'unknown';

  // Errors that our code or NestJS threw on purpose. Their message is meant for the caller.
  if (exception instanceof HttpException) {
    const statusCode = exception.getStatus();
    return {
      statusCode,
      code: getErrorCode(exception),
      message: exception.message,
      details: exception instanceof ValidationException ? exception.details : [],
      requestId,
    };
  }

  // BEST PRACTICE: tell the caller nothing about an unexpected error. Its message can contain SQL,
  // file names or private data, which would help an attacker. The full error is in our log.
  const statusCode = getClientErrorStatus(exception) ?? HttpStatus.INTERNAL_SERVER_ERROR;
  return {
    statusCode,
    code: codeForStatus(statusCode),
    message: STATUS_CODES[statusCode] ?? 'Error',
    details: [],
    requestId,
  };
}

/** Express reports some bad requests, such as a body that is too large, with its own errors. */
function getClientErrorStatus(exception: unknown): number | undefined {
  if (exception instanceof Error && 'statusCode' in exception) {
    const { statusCode } = exception;
    if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
      return statusCode;
    }
  }
  return undefined;
}

/** The fixed code of an error that was thrown on purpose, for example "EMAIL_ALREADY_USED". */
export function getErrorCode(exception: HttpException): string {
  return exception.errorCode ?? codeForStatus(exception.getStatus());
}

/** 404 becomes "NOT_FOUND". */
function codeForStatus(statusCode: number): string {
  return HttpStatus[statusCode] ?? 'UNKNOWN_ERROR';
}
