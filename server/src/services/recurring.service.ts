import {
  DomainError,
  ERROR_CODES,
  allocateSplit,
  getDuePeriods,
  todayInKolkata,
  type CreateRecurringBillInput,
  type ExpenseLedgerEntry,
  type RecurringBill,
  type UpdateRecurringBillInput,
} from '@splitspace/shared';
import { Types } from 'mongoose';

import { isDuplicateKeyError, withTransaction } from '../db/transaction';
import { ActivityModel } from '../models/activity.model';
import { RecurringBillModel } from '../models/recurringBill.model';
import { RecurringMaterializationModel } from '../models/recurringMaterialization.model';
import { ledgerRepository } from '../repositories/ledger.repository';
import { toExpenseLedgerEntry, toRecurringBill } from '../utils/mappers';
import { requireGroupMembership } from './group.service';

export interface MaterializationResult {
  readonly materializedCount: number;
  readonly createdEntries: ExpenseLedgerEntry[];
}

function assertPayerAndSplitMembers(
  payerId: string,
  orderedMemberIds: readonly string[],
): void {
  if (!orderedMemberIds.includes(payerId)) {
    throw new DomainError(
      ERROR_CODES.INVALID_MEMBER,
      422,
      `Payer ${payerId} is not a current group member`,
    );
  }
}

export async function materializeGroupRecurringBills(
  groupId: Types.ObjectId,
  actorId: Types.ObjectId,
  asOfDate: string = todayInKolkata(),
): Promise<MaterializationResult> {
  const group = await requireGroupMembership(groupId, actorId);
  const orderedMemberIds = group.members.map((m) => m.userId.toString());

  const activeBills = await RecurringBillModel.find({
    groupId,
    isActive: true,
  })
    .sort({ createdAt: 1, _id: 1 })
    .lean()
    .exec();

  const createdEntries: ExpenseLedgerEntry[] = [];

  for (const bill of activeBills) {
    const existingMaterializations = await RecurringMaterializationModel.find({
      billId: bill._id,
    })
      .select({ period: 1 })
      .lean()
      .exec();

    const materializedSet = new Set(existingMaterializations.map((m) => m.period));
    const duePeriods = getDuePeriods({
      cadence: bill.cadence,
      startDate: bill.startDate,
      dayOfMonth: bill.dayOfMonth,
      asOfDate,
      materializedPeriods: materializedSet,
    });

    for (const period of duePeriods) {
      const payerStr = bill.payerId.toString();
      assertPayerAndSplitMembers(payerStr, orderedMemberIds);
      const shares = allocateSplit(bill.amountPaise, bill.split, orderedMemberIds);

      try {
        const createdEntry = await withTransaction(async (session) => {
          const entryId = new Types.ObjectId();

          await RecurringMaterializationModel.create(
            [
              {
                groupId,
                billId: bill._id,
                period,
                entryId,
              },
            ],
            { session },
          );

          const expenseDoc = await ledgerRepository.createExpense(
            {
              _id: entryId,
              groupId,
              currency: 'INR',
              date: period,
              payerId: bill.payerId,
              amountPaise: bill.amountPaise,
              split: bill.split,
              shares,
              description: bill.description,
              category: bill.category,
              recurringBillId: bill._id,
              recurringPeriod: period,
              createdBy: bill.createdBy,
            },
            session,
          );

          await ActivityModel.create(
            [
              {
                groupId,
                type: 'recurring_materialized',
                actorId,
                entryId,
                metadata: {
                  billId: bill._id.toString(),
                  period,
                  description: bill.description,
                  amountPaise: bill.amountPaise,
                },
              },
            ],
            { session },
          );

          return toExpenseLedgerEntry(expenseDoc);
        });

        createdEntries.push(createdEntry);
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          continue;
        }
        throw err;
      }
    }
  }

  return {
    materializedCount: createdEntries.length,
    createdEntries,
  };
}

export async function createRecurringBill(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
  input: CreateRecurringBillInput,
): Promise<RecurringBill> {
  const group = await requireGroupMembership(groupId, userId);
  const orderedMemberIds = group.members.map((m) => m.userId.toString());

  assertPayerAndSplitMembers(input.payerId, orderedMemberIds);
  allocateSplit(input.amountPaise, input.split, orderedMemberIds);

  return withTransaction(async (session) => {
    const [created] = await RecurringBillModel.create(
      [
        {
          groupId,
          payerId: new Types.ObjectId(input.payerId),
          amountPaise: input.amountPaise,
          description: input.description,
          category: input.category,
          split: input.split,
          cadence: input.cadence,
          ...(input.dayOfMonth !== undefined ? { dayOfMonth: input.dayOfMonth } : {}),
          startDate: input.startDate,
          isActive: input.isActive,
          createdBy: userId,
        },
      ],
      { session },
    );
    if (created === undefined) {
      throw new Error('Failed to create recurring bill');
    }

    await ActivityModel.create(
      [
        {
          groupId,
          type: 'recurring_created',
          actorId: userId,
          metadata: {
            billId: created._id.toString(),
            description: created.description,
            amountPaise: created.amountPaise,
            cadence: created.cadence,
          },
        },
      ],
      { session },
    );

    return toRecurringBill(created);
  });
}

export async function listRecurringBills(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
): Promise<RecurringBill[]> {
  await requireGroupMembership(groupId, userId);
  const docs = await RecurringBillModel.find({ groupId })
    .sort({ createdAt: -1, _id: -1 })
    .lean()
    .exec();
  return docs.map(toRecurringBill);
}

export async function updateRecurringBill(
  groupId: Types.ObjectId,
  billId: Types.ObjectId,
  userId: Types.ObjectId,
  input: UpdateRecurringBillInput,
): Promise<RecurringBill> {
  const group = await requireGroupMembership(groupId, userId);
  const orderedMemberIds = group.members.map((m) => m.userId.toString());

  const existing = await RecurringBillModel.findOne({ _id: billId, groupId }).exec();
  if (existing === null) {
    throw new DomainError(ERROR_CODES.NOT_FOUND, 404, 'Recurring bill not found');
  }

  const nextPayerId = input.payerId ?? existing.payerId.toString();
  const nextAmount = input.amountPaise ?? existing.amountPaise;
  const nextSplit = input.split ?? existing.split;
  const nextCadence = input.cadence ?? existing.cadence;
  const nextDayOfMonth =
    nextCadence === 'weekly' ? undefined : (input.dayOfMonth ?? existing.dayOfMonth);

  if (nextCadence === 'monthly' && nextDayOfMonth === undefined) {
    throw new DomainError(
      ERROR_CODES.VALIDATION_ERROR,
      400,
      'dayOfMonth is required for monthly recurring bills',
    );
  }
  if (input.cadence === undefined && nextCadence === 'weekly' && input.dayOfMonth !== undefined) {
    throw new DomainError(
      ERROR_CODES.VALIDATION_ERROR,
      400,
      'dayOfMonth cannot be set on weekly recurring bills',
    );
  }

  assertPayerAndSplitMembers(nextPayerId, orderedMemberIds);
  allocateSplit(nextAmount, nextSplit, orderedMemberIds);

  return withTransaction(async (session) => {
    const updateDoc: Record<string, unknown> = {
      payerId: new Types.ObjectId(nextPayerId),
      amountPaise: nextAmount,
      description: input.description ?? existing.description,
      category: input.category ?? existing.category,
      split: nextSplit,
      cadence: nextCadence,
      startDate: input.startDate ?? existing.startDate,
      isActive: input.isActive ?? existing.isActive,
    };

    const unsetDoc: Record<string, 1> = {};
    if (nextDayOfMonth !== undefined) {
      updateDoc.dayOfMonth = nextDayOfMonth;
    } else {
      unsetDoc.dayOfMonth = 1;
    }

    const updated = await RecurringBillModel.findOneAndUpdate(
      { _id: billId, groupId },
      {
        $set: updateDoc,
        ...(Object.keys(unsetDoc).length > 0 ? { $unset: unsetDoc } : {}),
      },
      { returnDocument: 'after', session },
    )
      .lean()
      .exec();

    if (updated === null) {
      throw new DomainError(ERROR_CODES.NOT_FOUND, 404, 'Recurring bill not found');
    }

    await ActivityModel.create(
      [
        {
          groupId,
          type: 'recurring_updated',
          actorId: userId,
          metadata: {
            billId: billId.toString(),
            description: updated.description,
          },
        },
      ],
      { session },
    );

    return toRecurringBill(updated);
  });
}

export async function deleteRecurringBill(
  groupId: Types.ObjectId,
  billId: Types.ObjectId,
  userId: Types.ObjectId,
): Promise<{ deletedId: string }> {
  await requireGroupMembership(groupId, userId);

  return withTransaction(async (session) => {
    const deleted = await RecurringBillModel.findOneAndDelete(
      { _id: billId, groupId },
      { session },
    )
      .lean()
      .exec();
    if (deleted === null) {
      throw new DomainError(ERROR_CODES.NOT_FOUND, 404, 'Recurring bill not found');
    }

    await ActivityModel.create(
      [
        {
          groupId,
          type: 'recurring_deleted',
          actorId: userId,
          metadata: {
            billId: billId.toString(),
            description: deleted.description,
          },
        },
      ],
      { session },
    );

    return { deletedId: billId.toString() };
  });
}
