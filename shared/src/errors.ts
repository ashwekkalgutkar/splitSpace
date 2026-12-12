import { ERROR_CODES, type ErrorCode } from './constants';

export class DomainError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: unknown;

  public constructor(
    code: ErrorCode,
    statusCode: number,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.statusCode = statusCode;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export function createValidationError(message: string, details?: unknown): DomainError {
  return new DomainError(ERROR_CODES.VALIDATION_ERROR, 400, message, details);
}

export function createUnprocessableError(
  message: string,
  code: ErrorCode = ERROR_CODES.UNPROCESSABLE_ENTITY,
  details?: unknown,
): DomainError {
  return new DomainError(code, 422, message, details);
}
