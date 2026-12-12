import type {
  CreateExpenseInput,
  ExpenseListQuery,
  ReplaceExpenseInput,
  VoidEntryInput,
} from '@splitspace/shared';
import type { Request, Response } from 'express';

import { getAuthUserId } from '../middleware/auth';
import { parseObjectIdParam, requireIdempotencyKey } from '../middleware/validate';
import {
  createExpense,
  listExpenses,
  replaceExpense,
  voidExpense,
} from '../services/expense.service';

function optionalIdempotencyKey(req: Request): string | undefined {
  const raw = req.header('Idempotency-Key')?.trim();
  return raw !== undefined && raw.length > 0 ? raw : undefined;
}

export const expenseController = {
  async create(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const key = requireIdempotencyKey(req);
    const result = await createExpense(groupId, userId, key, req.body as CreateExpenseInput);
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
    const query = res.locals.validatedQuery as ExpenseListQuery;
    const page = await listExpenses(groupId, userId, query);
    res.status(200).json({ data: page.items, nextCursor: page.nextCursor });
  },

  async voidById(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const expenseId = parseObjectIdParam(req.params.id, 'expenseId');
    const key = optionalIdempotencyKey(req);
    const result = await voidExpense(expenseId, userId, req.body as VoidEntryInput, key);
    if (result.replayed) {
      res.setHeader('Idempotent-Replayed', 'true');
      res.status(200).json({ data: result.data });
      return;
    }
    res.status(201).json({ data: result.data });
  },

  async replaceById(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const expenseId = parseObjectIdParam(req.params.id, 'expenseId');
    const key = optionalIdempotencyKey(req);
    const result = await replaceExpense(
      expenseId,
      userId,
      req.body as ReplaceExpenseInput,
      key,
    );
    if (result.replayed) {
      res.setHeader('Idempotent-Replayed', 'true');
      res.status(200).json({ data: result.data });
      return;
    }
    res.status(201).json({ data: result.data });
  },
};
