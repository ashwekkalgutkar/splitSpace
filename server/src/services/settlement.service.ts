import {
  CURRENCY_CODE,
  DomainError,
  ERROR_CODES,
  todayInKolkata,
  type CreateSettlementInput,
  type ReversalLedgerEntry,
  type SettlementLedgerEntry,
  type VoidEntryInput,
} from '@splitspace/shared';
import { Types, type ClientSession } from 'mongoose';

import { isDuplicateKeyError, withTransaction } from '../db/transaction';
import { ActivityModel } from '../models/activity.model';
import { ledgerRepository } from '../repositories/ledger.repository';
import {
  computeRequestHash,
  runIdempotentMutation,
  type IdempotentResult,
} from '../utils/idempotency';
import { toReversalLedgerEntry, toSettlementLedgerEntry } from '../utils/mappers';
import { assertCanModifyEntry, requireGroupMembership } from './group.service';

export type SettlementView = SettlementLedgerEntry & {
  isVoided: boolean;
  reversedByEntryId?: string;
};

export async function createSettlement(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
  idempotencyKey: string,
  input: CreateSettlementInput,
): Promise<IdempotentResult<SettlementLedgerEntry>> {
  const group = await requireGroupMembership(groupId, userId);
  const memberIds = new Set(group.members.map((m) => m.userId.toString()));

  if (!memberIds.has(input.fromUserId) || !memberIds.has(input.toUserId)) {
    throw new DomainError(
      ERROR_CODES.INVALID_MEMBER,
      422,
      'Both settlement parties must be current group members',
    );
  }

  const requestHash = computeRequestHash(
    'POST',
    `/api/groups/${groupId.toString()}/settlements`,
    input,
  );
  const newEntryId = new Types.ObjectId();

  return runIdempotentMutation<SettlementLedgerEntry>({
    groupId,
    key: idempotencyKey,
    requestHash,
    resourceType: 'settlement',
    entryIds: [newEntryId],
    execute: async (session) => {
      const created = await ledgerRepository.createSettlement(
        {
          _id: newEntryId,
          groupId,
          currency: CURRENCY_CODE,
          date: input.date,
          fromUserId: new Types.ObjectId(input.fromUserId),
          toUserId: new Types.ObjectId(input.toUserId),
          amountPaise: input.amountPaise,
          note: input.note,
          createdBy: userId,
        },
        session,
      );

      await ActivityModel.create(
        [
          {
            groupId,
            type: 'settlement_recorded',
            actorId: userId,
            entryId: newEntryId,
            metadata: {
              fromUserId: input.fromUserId,
              toUserId: input.toUserId,
              amountPaise: input.amountPaise,
              date: input.date,
            },
          },
        ],
        { session },
      );

      return toSettlementLedgerEntry(created);
    },
    loadReplay: async (entryIds) => {
      const firstId = entryIds[0];
      if (firstId === undefined) {
        throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500, 'Missing replayed settlement');
      }
      const doc = await ledgerRepository.findById(firstId);
      if (doc === null) {
        throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500, 'Replayed settlement not found');
      }
      return toSettlementLedgerEntry(doc);
    },
  });
}

export async function listSettlements(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
): Promise<SettlementView[]> {
  await requireGroupMembership(groupId, userId);

  const [settlements, reversals] = await Promise.all([
    ledgerRepository.findSettlementsByGroup(groupId),
    ledgerRepository.findReversalsByGroup(groupId),
  ]);

  const reversedByMap = new Map<string, string>();
  for (const rev of reversals) {
    if (rev.reversesEntryId !== undefined) {
      reversedByMap.set(rev.reversesEntryId.toString(), rev._id.toString());
    }
  }

  return settlements.map((doc) => {
    const base = toSettlementLedgerEntry(doc);
    const reversedByEntryId = reversedByMap.get(base.id);
    if (reversedByEntryId !== undefined) {
      return { ...base, isVoided: true, reversedByEntryId };
    }
    return { ...base, isVoided: false };
  });
}

export async function voidSettlement(
  settlementId: Types.ObjectId,
  userId: Types.ObjectId,
  input: VoidEntryInput,
  idempotencyKey?: string,
): Promise<IdempotentResult<ReversalLedgerEntry>> {
  const target = await ledgerRepository.findById(settlementId);
  if (target === null || target.type !== 'settlement') {
    throw new DomainError(ERROR_CODES.NOT_FOUND, 404, 'Settlement not found');
  }

  const group = await requireGroupMembership(target.groupId, userId);
  assertCanModifyEntry(group, userId, target.createdBy);

  const existingReversal = await ledgerRepository.findReversalForEntry(
    target.groupId,
    settlementId,
  );
  if (existingReversal !== null && idempotencyKey === undefined) {
    throw new DomainError(
      ERROR_CODES.ALREADY_REVERSED,
      409,
      'Settlement has already been reversed',
    );
  }

  const reversalId = new Types.ObjectId();
  const today = todayInKolkata();

  const executeVoid = async (session: ClientSession): Promise<ReversalLedgerEntry> => {
    try {
      const reversalDoc = await ledgerRepository.createReversal(
        {
          _id: reversalId,
          groupId: target.groupId,
          date: today,
          reversesEntryId: settlementId,
          reason: input.reason,
          createdBy: userId,
        },
        session,
      );

      await ActivityModel.create(
        [
          {
            groupId: target.groupId,
            type: 'settlement_voided',
            actorId: userId,
            entryId: reversalId,
            metadata: {
              voidedEntryId: settlementId.toString(),
              amountPaise: target.amountPaise,
              ...(input.reason !== undefined ? { reason: input.reason } : {}),
            },
          },
        ],
        { session },
      );

      return toReversalLedgerEntry(reversalDoc);
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new DomainError(
          ERROR_CODES.ALREADY_REVERSED,
          409,
          'Settlement has already been reversed',
        );
      }
      throw err;
    }
  };

  if (idempotencyKey !== undefined) {
    const requestHash = computeRequestHash(
      'POST',
      `/api/settlements/${settlementId.toString()}/void`,
      input,
    );
    return runIdempotentMutation<ReversalLedgerEntry>({
      groupId: target.groupId,
      key: idempotencyKey,
      requestHash,
      resourceType: 'settlement_void',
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
