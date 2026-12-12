import type {
  CURRENCY_CODE,
  ExpenseCategory,
  MaterializedShare,
  SplitDefinition,
} from '@splitspace/shared';
import type { ClientSession, QueryFilter, Types } from 'mongoose';

import { LedgerEntryModel, type LedgerEntryDocument } from '../models/ledgerEntry.model';

export interface CreateExpenseRecordInput {
  readonly _id?: Types.ObjectId | undefined;
  readonly groupId: Types.ObjectId;
  readonly currency: typeof CURRENCY_CODE;
  readonly date: string;
  readonly payerId: Types.ObjectId;
  readonly amountPaise: number;
  readonly split: SplitDefinition;
  readonly shares: readonly MaterializedShare[];
  readonly description: string;
  readonly category: ExpenseCategory;
  readonly receiptNote?: string | undefined;
  readonly recurringBillId?: Types.ObjectId | undefined;
  readonly recurringPeriod?: string | undefined;
  readonly createdBy: Types.ObjectId;
}

export interface CreateSettlementRecordInput {
  readonly _id?: Types.ObjectId | undefined;
  readonly groupId: Types.ObjectId;
  readonly currency: typeof CURRENCY_CODE;
  readonly date: string;
  readonly fromUserId: Types.ObjectId;
  readonly toUserId: Types.ObjectId;
  readonly amountPaise: number;
  readonly note?: string | undefined;
  readonly createdBy: Types.ObjectId;
}

export interface CreateReversalRecordInput {
  readonly _id?: Types.ObjectId | undefined;
  readonly groupId: Types.ObjectId;
  readonly date: string;
  readonly reversesEntryId: Types.ObjectId;
  readonly reason?: string | undefined;
  readonly createdBy: Types.ObjectId;
}

// Append-only repository: intentionally exposes create and read queries only, never update or delete.
export const ledgerRepository = {
  async createExpense(
    input: CreateExpenseRecordInput,
    session: ClientSession,
  ): Promise<LedgerEntryDocument> {
    const [created] = await LedgerEntryModel.create(
      [
        {
          ...(input._id !== undefined ? { _id: input._id } : {}),
          groupId: input.groupId,
          type: 'expense',
          currency: input.currency,
          date: input.date,
          payerId: input.payerId,
          amountPaise: input.amountPaise,
          split: input.split,
          shares: [...input.shares],
          description: input.description,
          category: input.category,
          ...(input.receiptNote !== undefined ? { receiptNote: input.receiptNote } : {}),
          ...(input.recurringBillId !== undefined
            ? { recurringBillId: input.recurringBillId }
            : {}),
          ...(input.recurringPeriod !== undefined
            ? { recurringPeriod: input.recurringPeriod }
            : {}),
          createdBy: input.createdBy,
        },
      ],
      { session },
    );
    if (created === undefined) {
      throw new Error('Failed to create expense ledger entry');
    }
    return created;
  },

  async createSettlement(
    input: CreateSettlementRecordInput,
    session: ClientSession,
  ): Promise<LedgerEntryDocument> {
    const [created] = await LedgerEntryModel.create(
      [
        {
          ...(input._id !== undefined ? { _id: input._id } : {}),
          groupId: input.groupId,
          type: 'settlement',
          currency: input.currency,
          date: input.date,
          fromUserId: input.fromUserId,
          toUserId: input.toUserId,
          amountPaise: input.amountPaise,
          ...(input.note !== undefined ? { note: input.note } : {}),
          createdBy: input.createdBy,
        },
      ],
      { session },
    );
    if (created === undefined) {
      throw new Error('Failed to create settlement ledger entry');
    }
    return created;
  },

  async createReversal(
    input: CreateReversalRecordInput,
    session: ClientSession,
  ): Promise<LedgerEntryDocument> {
    const [created] = await LedgerEntryModel.create(
      [
        {
          ...(input._id !== undefined ? { _id: input._id } : {}),
          groupId: input.groupId,
          type: 'reversal',
          date: input.date,
          reversesEntryId: input.reversesEntryId,
          ...(input.reason !== undefined ? { reason: input.reason } : {}),
          createdBy: input.createdBy,
        },
      ],
      { session },
    );
    if (created === undefined) {
      throw new Error('Failed to create reversal ledger entry');
    }
    return created;
  },

  async findById(id: Types.ObjectId, session?: ClientSession) {
    const q = LedgerEntryModel.findById(id);
    if (session !== undefined) {
      q.session(session);
    }
    return q.lean().exec();
  },

  async findByIds(ids: readonly Types.ObjectId[]) {
    return LedgerEntryModel.find({ _id: { $in: [...ids] } })
      .lean()
      .exec();
  },

  async findAllByGroup(groupId: Types.ObjectId, session?: ClientSession) {
    const q = LedgerEntryModel.find({ groupId }).sort({ createdAt: 1, _id: 1 });
    if (session !== undefined) {
      q.session(session);
    }
    return q.lean().exec();
  },

  async findReversalsByGroup(groupId: Types.ObjectId) {
    return LedgerEntryModel.find({ groupId, type: 'reversal' })
      .select({ _id: 1, reversesEntryId: 1 })
      .lean()
      .exec();
  },

  async findReversalForEntry(
    groupId: Types.ObjectId,
    targetId: Types.ObjectId,
    session?: ClientSession,
  ) {
    const q = LedgerEntryModel.findOne({
      groupId,
      type: 'reversal',
      reversesEntryId: targetId,
    });
    if (session !== undefined) {
      q.session(session);
    }
    return q.lean().exec();
  },

  async findExpensesFiltered(params: {
    readonly groupId: Types.ObjectId;
    readonly payerId?: Types.ObjectId | undefined;
    readonly category?: ExpenseCategory | undefined;
    readonly from?: string | undefined;
    readonly to?: string | undefined;
    readonly excludedIds?: readonly Types.ObjectId[] | undefined;
    readonly cursor?: { readonly date: string; readonly id: Types.ObjectId } | undefined;
    readonly limit: number;
  }) {
    const filter: QueryFilter<LedgerEntryDocument> = {
      groupId: params.groupId,
      type: 'expense',
    };

    if (params.payerId !== undefined) {
      filter.payerId = params.payerId;
    }
    if (params.category !== undefined) {
      filter.category = params.category;
    }
    if (params.from !== undefined || params.to !== undefined) {
      const dateCond: Record<string, string> = {};
      if (params.from !== undefined) dateCond.$gte = params.from;
      if (params.to !== undefined) dateCond.$lte = params.to;
      filter.date = dateCond;
    }
    if (params.excludedIds !== undefined && params.excludedIds.length > 0) {
      filter._id = { $nin: [...params.excludedIds] };
    }

    const andClauses: QueryFilter<LedgerEntryDocument>[] = [filter];
    if (params.cursor !== undefined) {
      andClauses.push({
        $or: [
          { date: { $lt: params.cursor.date } },
          { date: params.cursor.date, _id: { $lt: params.cursor.id } },
        ],
      });
    }

    const queryFilter = andClauses.length === 1 ? filter : { $and: andClauses };
    return LedgerEntryModel.find(queryFilter)
      .sort({ date: -1, _id: -1 })
      .limit(params.limit + 1)
      .lean()
      .exec();
  },

  async findSettlementsByGroup(groupId: Types.ObjectId, limit = 50) {
    return LedgerEntryModel.find({ groupId, type: 'settlement' })
      .sort({ date: -1, _id: -1 })
      .limit(limit)
      .lean()
      .exec();
  },
};
