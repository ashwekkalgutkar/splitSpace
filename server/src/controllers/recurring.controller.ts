import type { CreateRecurringBillInput, UpdateRecurringBillInput } from '@splitspace/shared';
import type { Request, Response } from 'express';

import { getAuthUserId } from '../middleware/auth';
import { parseObjectIdParam } from '../middleware/validate';
import {
  createRecurringBill,
  deleteRecurringBill,
  listRecurringBills,
  materializeGroupRecurringBills,
  updateRecurringBill,
} from '../services/recurring.service';

export const recurringController = {
  async create(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const bill = await createRecurringBill(groupId, userId, req.body as CreateRecurringBillInput);
    res.status(201).json({ data: bill });
  },

  async list(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const bills = await listRecurringBills(groupId, userId);
    res.status(200).json({ data: bills });
  },

  async update(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const billId = parseObjectIdParam(req.params.billId, 'billId');
    const updated = await updateRecurringBill(
      groupId,
      billId,
      userId,
      req.body as UpdateRecurringBillInput,
    );
    res.status(200).json({ data: updated });
  },

  async remove(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const billId = parseObjectIdParam(req.params.billId, 'billId');
    const result = await deleteRecurringBill(groupId, billId, userId);
    res.status(200).json({ data: result });
  },

  async materialize(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const result = await materializeGroupRecurringBills(groupId, userId);
    res.status(200).json({ data: result });
  },
};
