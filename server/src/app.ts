import { ERROR_CODES } from '@splitspace/shared';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';

import type { AppEnv } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { createApiRouter } from './routes/api.routes';

export interface CreateAppOptions {
  readonly authRateLimitMax?: number;
}

export function createApp(env: AppEnv, options: CreateAppOptions = {}): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: options.authRateLimitMax ?? (env.NODE_ENV === 'test' ? 500 : 40),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: ERROR_CODES.RATE_LIMITED,
        message: 'Too many authentication attempts; please try again later',
      },
    },
  });

  app.use('/api', createApiRouter(env, authRateLimiter));

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: ERROR_CODES.NOT_FOUND,
        message: 'Route not found',
      },
    });
  });

  app.use(errorHandler);
  return app;
}
