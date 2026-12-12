import type { ActivityQuery, StatementQuery } from '@splitspace/shared';
import type { Request, Response } from 'express';

import { getAuthUserId } from '../middleware/auth';
import { parseObjectIdParam } from '../middleware/validate';
import { getGroupBalances, getMonthlyStatement, listActivity } from '../services/analytics.service';

export const analyticsController = {
  async balances(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const result = await getGroupBalances(groupId, userId);
    res.status(200).json({ data: result });
  },

  async statement(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const query = res.locals.validatedQuery as StatementQuery;
    const statement = await getMonthlyStatement(groupId, userId, query.month);
    res.status(200).json({ data: statement });
  },

  async activity(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const query = res.locals.validatedQuery as ActivityQuery;
    const page = await listActivity(groupId, userId, query);
    res.status(200).json({ data: page.items, nextCursor: page.nextCursor });
  },
};
