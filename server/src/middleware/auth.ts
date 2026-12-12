import { DomainError, ERROR_CODES } from '@splitspace/shared';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';

import type { AppEnv } from '../config/env';

export const AUTH_COOKIE_NAME = 'splitspace_token';

interface AuthTokenPayload {
  userId: string;
}

export function signAuthToken(userId: string, env: AppEnv): string {
  return jwt.sign({ userId }, env.JWT_SECRET, {
    expiresIn: '7d',
  });
}

export function setAuthCookie(res: Response, token: string, env: AppEnv): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res: Response, env: AppEnv): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });
}

export function requireAuth(env: AppEnv) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const token = cookies?.[AUTH_COOKIE_NAME];
    if (typeof token !== 'string' || token.length === 0) {
      next(new DomainError(ERROR_CODES.UNAUTHORIZED, 401, 'Authentication required'));
      return;
    }

    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as Partial<AuthTokenPayload>;
      if (typeof decoded.userId !== 'string' || !Types.ObjectId.isValid(decoded.userId)) {
        next(new DomainError(ERROR_CODES.UNAUTHORIZED, 401, 'Invalid authentication token'));
        return;
      }
      res.locals.userId = new Types.ObjectId(decoded.userId);
      next();
    } catch {
      next(new DomainError(ERROR_CODES.UNAUTHORIZED, 401, 'Invalid or expired authentication token'));
    }
  };
}

export function getAuthUserId(res: Response): Types.ObjectId {
  const userId = res.locals.userId as Types.ObjectId | undefined;
  if (userId === undefined) {
    throw new DomainError(ERROR_CODES.UNAUTHORIZED, 401, 'Authentication required');
  }
  return userId;
}
