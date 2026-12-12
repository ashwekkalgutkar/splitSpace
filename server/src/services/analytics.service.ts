import {
  EXPENSE_CATEGORIES,
  foldLedger,
  monthBounds,
  safeAddPaise,
  simplifyDebts,
  subtractPaise,
  type ActivityItem,
  type ActivityQuery,
  type ExpenseCategory,
  type GroupBalancesResponse,
  type MemberBalance,
  type MonthlyStatement,
} from '@splitspace/shared';
import type { QueryFilter, Types } from 'mongoose';

import { ActivityModel, type ActivityDocument } from '../models/activity.model';
import { ledgerRepository } from '../repositories/ledger.repository';
import { decodeObjectIdCursor, encodeObjectIdCursor } from '../utils/cursor';
import { toActivityItem, toLedgerEntry } from '../utils/mappers';
import { requireGroupMembership } from './group.service';
import { materializeGroupRecurringBills } from './recurring.service';

export async function getGroupBalances(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
): Promise<GroupBalancesResponse> {
  const group = await requireGroupMembership(groupId, userId);
  await materializeGroupRecurringBills(groupId, userId);

  const memberIds = group.members.map((m) => m.userId.toString());
  const rawEntries = await ledgerRepository.findAllByGroup(groupId);
  const entries = rawEntries.map(toLedgerEntry);

  const folded = foldLedger(entries, memberIds);
  const simplifiedTransfers = simplifyDebts(folded.balances);

  const balances: MemberBalance[] = memberIds.map((memberId) => {
    const totals = folded.memberTotals[memberId];
    return (
      totals ?? {
        userId: memberId,
        paidPaise: 0,
        owedPaise: 0,
        settledOutPaise: 0,
        settledInPaise: 0,
        netPaise: 0,
      }
    );
  });

  return { balances, simplifiedTransfers };
}

export async function getMonthlyStatement(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
  month: string,
): Promise<MonthlyStatement> {
  const group = await requireGroupMembership(groupId, userId);
  const memberIds = group.members.map((m) => m.userId.toString());
  const { start, end } = monthBounds(month);

  const rawEntries = await ledgerRepository.findAllByGroup(groupId);
  const entries = rawEntries.map(toLedgerEntry);

  // Full-ledger fold verifies reversal invariants and identifies reversed entry IDs.
  const folded = foldLedger(entries, memberIds);
  const reversedIds = new Set(folded.reversedEntryIds);

  const categoryTotals = new Map<ExpenseCategory, { totalPaise: number; count: number }>();
  const dayTotals = new Map<string, { totalPaise: number; count: number }>();
  const memberStats = new Map<string, { paidPaise: number; owedPaise: number }>();

  for (const memberId of memberIds) {
    memberStats.set(memberId, { paidPaise: 0, owedPaise: 0 });
  }

  let entryCount = 0;

  for (const entry of entries) {
    if (entry.type !== 'expense' || reversedIds.has(entry.id)) {
      continue;
    }
    if (entry.date < start || entry.date > end) {
      continue;
    }

    entryCount += 1;

    const prevCat = categoryTotals.get(entry.category) ?? { totalPaise: 0, count: 0 };
    categoryTotals.set(entry.category, {
      totalPaise: safeAddPaise(prevCat.totalPaise, entry.amountPaise, 'category total'),
      count: prevCat.count + 1,
    });

    const prevDay = dayTotals.get(entry.date) ?? { totalPaise: 0, count: 0 };
    dayTotals.set(entry.date, {
      totalPaise: safeAddPaise(prevDay.totalPaise, entry.amountPaise, 'day total'),
      count: prevDay.count + 1,
    });

    const payerStat = memberStats.get(entry.payerId) ?? { paidPaise: 0, owedPaise: 0 };
    payerStat.paidPaise = safeAddPaise(payerStat.paidPaise, entry.amountPaise, 'member paid');
    memberStats.set(entry.payerId, payerStat);

    for (const share of entry.shares) {
      const shareStat = memberStats.get(share.userId) ?? { paidPaise: 0, owedPaise: 0 };
      shareStat.owedPaise = safeAddPaise(shareStat.owedPaise, share.amountPaise, 'member owed');
      memberStats.set(share.userId, shareStat);
    }
  }

  const byCategory = EXPENSE_CATEGORIES.flatMap((category) => {
    const row = categoryTotals.get(category);
    if (row === undefined) {
      return [];
    }
    return [{ category, totalPaise: row.totalPaise, count: row.count }];
  }).sort((a, b) => b.totalPaise - a.totalPaise);

  const byMember = [...memberStats.entries()].map(([memberId, stat]) => ({
    userId: memberId,
    paidPaise: stat.paidPaise,
    owedPaise: stat.owedPaise,
    netPaise: subtractPaise(stat.paidPaise, stat.owedPaise, 'member net'),
  }));

  const byDay = [...dayTotals.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, row]) => ({
      date,
      totalPaise: row.totalPaise,
      count: row.count,
    }));

  return {
    month,
    byCategory,
    byMember,
    byDay,
    entryCount,
  };
}

export async function listActivity(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
  query: ActivityQuery,
): Promise<{ items: ActivityItem[]; nextCursor: string | null }> {
  await requireGroupMembership(groupId, userId);

  const filter: QueryFilter<ActivityDocument> = { groupId };
  if (query.cursor !== undefined) {
    filter._id = { $lt: decodeObjectIdCursor(query.cursor) };
  }

  const docs = await ActivityModel.find(filter)
    .sort({ _id: -1 })
    .limit(query.limit + 1)
    .lean()
    .exec();

  const hasMore = docs.length > query.limit;
  const sliced = hasMore ? docs.slice(0, query.limit) : docs;
  const last = sliced[sliced.length - 1];
  const nextCursor =
    hasMore && last !== undefined ? encodeObjectIdCursor(last._id.toString()) : null;

  return {
    items: sliced.map(toActivityItem),
    nextCursor,
  };
}
