import type { CreateSettlementInput, VoidEntryInput } from '@splitspace/shared';
import type { Request, Response } from 'express';

import { getAuthUserId } from '../middleware/auth';
import { parseObjectIdParam, requireIdempotencyKey } from '../middleware/validate';
import {
  createSettlement,
  listSettlements,
  voidSettlement,
} from '../services/settlement.service';

export const settlementController = {
  async create(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const key = requireIdempotencyKey(req);
    const result = await createSettlement(
      groupId,
      userId,
      key,
      req.body as CreateSettlementInput,
    );
    if (result.replayed) {
      res.setHeader('Idempotent-Replayed', 'true');
      res.status(200).json({ data: result.data });
      return;
    }
    res.status(201).json({ data: result.data });
  },

  async list(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const items = await listSettlements(groupId, userId);
    res.status(200).json({ data: items });
  },

  async voidById(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const settlementId = parseObjectIdParam(req.params.id, 'settlementId');
    const rawKey = req.header('Idempotency-Key')?.trim();
    const key = rawKey !== undefined && rawKey.length > 0 ? rawKey : undefined;
    const result = await voidSettlement(settlementId, userId, req.body as VoidEntryInput, key);
    if (result.replayed) {
      res.setHeader('Idempotent-Replayed', 'true');
      res.status(200).json({ data: result.data });
      return;
    }
    res.status(201).json({ data: result.data });
  },
};
