import { DomainError, ERROR_CODES, type ApiErrorBody } from '@splitspace/shared';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

import { logError } from '../config/logger';
import { isDuplicateKeyError } from '../db/transaction';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response<ApiErrorBody>,
  _next: NextFunction,
): void {
  if (err instanceof DomainError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid request input',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err) {
    res.status(400).json({
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Malformed JSON request body',
      },
    });
    return;
  }

  if (isDuplicateKeyError(err)) {
    res.status(409).json({
      error: {
        code: ERROR_CODES.CONFLICT,
        message: 'Resource already exists',
      },
    });
    return;
  }

  logError('Unhandled server error', {
    error: err instanceof Error ? err.message : String(err),
  });
  res.status(500).json({
    error: {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'An unexpected internal error occurred',
    },
  });
}
