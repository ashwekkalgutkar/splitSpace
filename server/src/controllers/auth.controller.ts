import type { LoginInput, RegisterInput } from '@splitspace/shared';
import type { Request, Response } from 'express';

import type { AppEnv } from '../config/env';
import {
  clearAuthCookie,
  getAuthUserId,
  setAuthCookie,
  signAuthToken,
} from '../middleware/auth';
import { getUserById, loginUser, registerUser } from '../services/auth.service';

export function createAuthController(env: AppEnv) {
  return {
    async register(req: Request, res: Response): Promise<void> {
      const user = await registerUser(req.body as RegisterInput);
      const token = signAuthToken(user.id, env);
      setAuthCookie(res, token, env);
      res.status(201).json({ data: { user } });
    },

    async login(req: Request, res: Response): Promise<void> {
      const user = await loginUser(req.body as LoginInput);
      const token = signAuthToken(user.id, env);
      setAuthCookie(res, token, env);
      res.status(200).json({ data: { user } });
    },

    logout(_req: Request, res: Response): void {
      clearAuthCookie(res, env);
      res.status(200).json({ data: { loggedOut: true } });
    },

    async me(_req: Request, res: Response): Promise<void> {
      const userId = getAuthUserId(res);
      const user = await getUserById(userId);
      res.status(200).json({ data: { user } });
    },
  };
}
