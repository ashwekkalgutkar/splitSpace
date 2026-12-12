import {
  CURRENCY_CODE,
  DomainError,
  ERROR_CODES,
  allocateSplit,
  todayInKolkata,
  type CreateExpenseInput,
  type ExpenseLedgerEntry,
  type ExpenseListQuery,
  type ReplaceExpenseInput,
  type ReversalLedgerEntry,
  type VoidEntryInput,
} from '@splitspace/shared';
import { Types, type ClientSession } from 'mongoose';

import { isDuplicateKeyError, withTransaction } from '../db/transaction';
import { ActivityModel } from '../models/activity.model';
import { ledgerRepository } from '../repositories/ledger.repository';
import { decodeExpenseCursor, encodeExpenseCursor } from '../utils/cursor';
import {
  computeRequestHash,
  runIdempotentMutation,
  type IdempotentResult,
} from '../utils/idempotency';
import { toExpenseLedgerEntry, toReversalLedgerEntry } from '../utils/mappers';
import { assertCanModifyEntry, requireGroupMembership } from './group.service';

export type ExpenseView = ExpenseLedgerEntry & {
  isVoided: boolean;
  reversedByEntryId?: string;
};

export interface ExpenseListPage {
  readonly items: ExpenseView[];
  readonly nextCursor: string | null;
}

export interface ReplaceExpenseResult {
  readonly reversal: ReversalLedgerEntry;
  readonly expense: ExpenseLedgerEntry;
}

export async function createExpense(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
  idempotencyKey: string,
  input: CreateExpenseInput,
): Promise<IdempotentResult<ExpenseLedgerEntry>> {
  const group = await requireGroupMembership(groupId, userId);
  const orderedMemberIds = group.members.map((m) => m.userId.toString());

  if (!orderedMemberIds.includes(input.payerId)) {
    throw new DomainError(
      ERROR_CODES.INVALID_MEMBER,
      422,
      `Payer ${input.payerId} is not a current group member`,
    );
  }

  const shares = allocateSplit(input.amountPaise, input.split, orderedMemberIds);
  const requestHash = computeRequestHash(
    'POST',
    `/api/groups/${groupId.toString()}/expenses`,
    input,
  );
  const newEntryId = new Types.ObjectId();

  return runIdempotentMutation<ExpenseLedgerEntry>({
    groupId,
    key: idempotencyKey,
    requestHash,
    resourceType: 'expense',
    entryIds: [newEntryId],
    execute: async (session) => {
      const created = await ledgerRepository.createExpense(
        {
          _id: newEntryId,
          groupId,
          currency: CURRENCY_CODE,
          date: input.date,
          payerId: new Types.ObjectId(input.payerId),
          amountPaise: input.amountPaise,
          split: input.split,
          shares,
          description: input.description,
          category: input.category,
          receiptNote: input.receiptNote,
          createdBy: userId,
        },
        session,
      );

      await ActivityModel.create(
        [
          {
            groupId,
            type: 'expense_added',
            actorId: userId,
            entryId: newEntryId,
            metadata: {
              description: input.description,
              amountPaise: input.amountPaise,
              category: input.category,
              date: input.date,
            },
          },
        ],
        { session },
      );

      return toExpenseLedgerEntry(created);
    },
    loadReplay: async (entryIds) => {
      const firstId = entryIds[0];
      if (firstId === undefined) {
        throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500, 'Missing idempotent entry reference');
      }
      const doc = await ledgerRepository.findById(firstId);
      if (doc === null) {
        throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500, 'Replayed expense not found');
      }
      return toExpenseLedgerEntry(doc);
    },
  });
}

export async function listExpenses(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
  query: ExpenseListQuery,
): Promise<ExpenseListPage> {
  await requireGroupMembership(groupId, userId);

  const reversals = await ledgerRepository.findReversalsByGroup(groupId);
  const reversedByMap = new Map<string, string>();
  const reversedObjectIds: Types.ObjectId[] = [];
  for (const rev of reversals) {
    if (rev.reversesEntryId !== undefined) {
      reversedByMap.set(rev.reversesEntryId.toString(), rev._id.toString());
      reversedObjectIds.push(rev.reversesEntryId);
    }
  }

  const cursor = query.cursor !== undefined ? decodeExpenseCursor(query.cursor) : undefined;
  const payerObjectId =
    query.payerId !== undefined && Types.ObjectId.isValid(query.payerId)
      ? new Types.ObjectId(query.payerId)
      : undefined;

  if (query.payerId !== undefined && payerObjectId === undefined) {
    return { items: [], nextCursor: null };
  }

  const includeVoided = query.includeVoided === true;
  const rows = await ledgerRepository.findExpensesFiltered({
    groupId,
    payerId: payerObjectId,
    category: query.category,
    from: query.from,
    to: query.to,
    excludedIds: includeVoided ? undefined : reversedObjectIds,
    cursor,
    limit: query.limit,
  });

  const hasMore = rows.length > query.limit;
  const sliced = hasMore ? rows.slice(0, query.limit) : rows;
  const last = sliced[sliced.length - 1];
  const nextCursor =
    hasMore && last !== undefined ? encodeExpenseCursor(last.date, last._id.toString()) : null;

  const items: ExpenseView[] = sliced.map((doc) => {
    const base = toExpenseLedgerEntry(doc);
    const reversedByEntryId = reversedByMap.get(base.id);
    if (reversedByEntryId !== undefined) {
      return {
        ...base,
        isVoided: true,
        reversedByEntryId,
      };
    }
    return {
      ...base,
      isVoided: false,
    };
  });

  return { items, nextCursor };
}

async function createReversalTx(
  params: {
    readonly reversalId: Types.ObjectId;
    readonly groupId: Types.ObjectId;
    readonly targetId: Types.ObjectId;
    readonly reason: string | undefined;
    readonly userId: Types.ObjectId;
    readonly today: string;
  },
  session: ClientSession,
): Promise<ReversalLedgerEntry> {
  try {
    const reversalDoc = await ledgerRepository.createReversal(
      {
        _id: params.reversalId,
        groupId: params.groupId,
        date: params.today,
        reversesEntryId: params.targetId,
        reason: params.reason,
        createdBy: params.userId,
      },
      session,
    );
    return toReversalLedgerEntry(reversalDoc);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new DomainError(
        ERROR_CODES.ALREADY_REVERSED,
        409,
        'This entry has already been reversed',
      );
    }
    throw err;
  }
}

export async function voidExpense(
  expenseId: Types.ObjectId,
  userId: Types.ObjectId,
  input: VoidEntryInput,
  idempotencyKey?: string,
): Promise<IdempotentResult<ReversalLedgerEntry>> {
  const target = await ledgerRepository.findById(expenseId);
  if (target === null || target.type !== 'expense') {
    throw new DomainError(ERROR_CODES.NOT_FOUND, 404, 'Expense not found');
  }

  const group = await requireGroupMembership(target.groupId, userId);
  assertCanModifyEntry(group, userId, target.createdBy);

  const existingReversal = await ledgerRepository.findReversalForEntry(target.groupId, expenseId);
  if (existingReversal !== null) {
    if (idempotencyKey === undefined) {
      throw new DomainError(
        ERROR_CODES.ALREADY_REVERSED,
        409,
        'Expense has already been reversed',
      );
    }
  }

  const reversalId = new Types.ObjectId();
  const today = todayInKolkata();

  const executeVoid = async (session: ClientSession): Promise<ReversalLedgerEntry> => {
    const reversal = await createReversalTx(
      {
        reversalId,
        groupId: target.groupId,
        targetId: expenseId,
        reason: input.reason,
        userId,
        today,
      },
      session,
    );

    await ActivityModel.create(
      [
        {
          groupId: target.groupId,
          type: 'expense_voided',
          actorId: userId,
          entryId: reversalId,
          metadata: {
            voidedEntryId: expenseId.toString(),
            description: target.description,
            amountPaise: target.amountPaise,
            ...(input.reason !== undefined ? { reason: input.reason } : {}),
          },
        },
      ],
      { session },
    );

    return reversal;
  };

  if (idempotencyKey !== undefined) {
    const requestHash = computeRequestHash(
      'POST',
      `/api/expenses/${expenseId.toString()}/void`,
      input,
    );
    return runIdempotentMutation<ReversalLedgerEntry>({
      groupId: target.groupId,
      key: idempotencyKey,
      requestHash,
      resourceType: 'expense_void',
      entryIds: [reversalId],
      execute: executeVoid,
      loadReplay: async (entryIds) => {
        const revId = entryIds[0];
        if (revId === undefined) {
          throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500, 'Missing replayed reversal');
        }
        const doc = await ledgerRepository.findById(revId);
        if (doc === null) {
          throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500, 'Replayed reversal not found');
        }
        return toReversalLedgerEntry(doc);
      },
    });
  }

  const data = await withTransaction(executeVoid);
  return { replayed: false, data };
}

export async function replaceExpense(
  expenseId: Types.ObjectId,
  userId: Types.ObjectId,
  input: ReplaceExpenseInput,
  idempotencyKey?: string,
): Promise<IdempotentResult<ReplaceExpenseResult>> {
  const target = await ledgerRepository.findById(expenseId);
  if (target === null || target.type !== 'expense') {
    throw new DomainError(ERROR_CODES.NOT_FOUND, 404, 'Expense not found');
  }

  const group = await requireGroupMembership(target.groupId, userId);
  assertCanModifyEntry(group, userId, target.createdBy);

  const orderedMemberIds = group.members.map((m) => m.userId.toString());
  if (!orderedMemberIds.includes(input.payerId)) {
    throw new DomainError(
      ERROR_CODES.INVALID_MEMBER,
      422,
      `Payer ${input.payerId} is not a current group member`,
    );
  }
  const shares = allocateSplit(input.amountPaise, input.split, orderedMemberIds);

  const existingReversal = await ledgerRepository.findReversalForEntry(target.groupId, expenseId);
  if (existingReversal !== null && idempotencyKey === undefined) {
    throw new DomainError(
      ERROR_CODES.ALREADY_REVERSED,
      409,
      'Expense has already been reversed',
    );
  }

  const reversalId = new Types.ObjectId();
  const replacementId = new Types.ObjectId();
  const today = todayInKolkata();

  const executeReplace = async (session: ClientSession): Promise<ReplaceExpenseResult> => {
    const reversal = await createReversalTx(
      {
        reversalId,
        groupId: target.groupId,
        targetId: expenseId,
        reason: input.reason ?? 'Replaced expense',
        userId,
        today,
      },
      session,
    );

    const replacementDoc = await ledgerRepository.createExpense(
      {
        _id: replacementId,
        groupId: target.groupId,
        currency: CURRENCY_CODE,
        date: input.date,
        payerId: new Types.ObjectId(input.payerId),
        amountPaise: input.amountPaise,
        split: input.split,
        shares,
        description: input.description,
        category: input.category,
        receiptNote: input.receiptNote,
        createdBy: userId,
      },
      session,
    );

    await ActivityModel.create(
      [
        {
          groupId: target.groupId,
          type: 'expense_replaced',
          actorId: userId,
          entryId: replacementId,
          metadata: {
            voidedEntryId: expenseId.toString(),
            reversalEntryId: reversalId.toString(),
            replacementEntryId: replacementId.toString(),
            description: input.description,
            amountPaise: input.amountPaise,
          },
        },
      ],
      { session },
    );

    return {
      reversal,
      expense: toExpenseLedgerEntry(replacementDoc),
    };
  };

  if (idempotencyKey !== undefined) {
    const requestHash = computeRequestHash(
      'POST',
      `/api/expenses/${expenseId.toString()}/replace`,
      input,
    );
    return runIdempotentMutation<ReplaceExpenseResult>({
      groupId: target.groupId,
      key: idempotencyKey,
      requestHash,
      resourceType: 'expense_replace',
      entryIds: [reversalId, replacementId],
      execute: executeReplace,
      loadReplay: async (entryIds) => {
        const revId = entryIds[0];
        const repId = entryIds[1];
        if (revId === undefined || repId === undefined) {
          throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500, 'Missing replayed replace entries');
        }
        const docs = await ledgerRepository.findByIds([revId, repId]);
        const revDoc = docs.find((d) => d._id.equals(revId));
        const repDoc = docs.find((d) => d._id.equals(repId));
        if (revDoc === undefined || repDoc === undefined) {
          throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500, 'Replayed replace entries missing');
        }
        return {
          reversal: toReversalLedgerEntry(revDoc),
          expense: toExpenseLedgerEntry(repDoc),
        };
      },
    });
  }

  const data = await withTransaction(executeReplace);
  return { replayed: false, data };
}
