import { DomainError, ERROR_CODES } from '@splitspace/shared';
import type { NextFunction, Request, Response } from 'express';
import { Types } from 'mongoose';
import type { ZodType } from 'zod';

export function validateBody<TOutput>(schema: ZodType<TOutput>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      next(parsed.error);
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function validateQuery<TOutput>(schema: ZodType<TOutput>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      next(parsed.error);
      return;
    }
    res.locals.validatedQuery = parsed.data;
    next();
  };
}

export function parseObjectIdParam(rawId: string | undefined, label = 'id'): Types.ObjectId {
  if (rawId === undefined || !Types.ObjectId.isValid(rawId)) {
    throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400, `Invalid ${label}`);
  }
  return new Types.ObjectId(rawId);
}

export function requireIdempotencyKey(req: Request): string {
  const raw = req.header('Idempotency-Key');
  if (raw === undefined || raw.trim().length === 0 || raw.trim().length > 128) {
    throw new DomainError(
      ERROR_CODES.IDEMPOTENCY_KEY_REQUIRED,
      400,
      'Idempotency-Key header is required',
    );
  }
  return raw.trim();
}
