import { ERROR_CODES } from './constants';
import { createUnprocessableError } from './errors';
import { safeAddPaise, subtractPaise, sumPaise } from './money';
import type {
  ExpenseLedgerEntry,
  LedgerEntry,
  MemberBalance,
  SettlementLedgerEntry,
} from './schemas';

interface MutableTotals {
  paidPaise: number;
  owedPaise: number;
  settledOutPaise: number;
  settledInPaise: number;
  netPaise: number;
}

export interface LedgerFoldResult {
  readonly balances: Readonly<Record<string, number>>;
  readonly memberTotals: Readonly<Record<string, MemberBalance>>;
  readonly reversedEntryIds: readonly string[];
}

function ensureMember(
  map: Map<string, MutableTotals>,
  userId: string,
): MutableTotals {
  const existing = map.get(userId);
  if (existing !== undefined) {
    return existing;
  }
  const created: MutableTotals = {
    paidPaise: 0,
    owedPaise: 0,
    settledOutPaise: 0,
    settledInPaise: 0,
    netPaise: 0,
  };
  map.set(userId, created);
  return created;
}

function applyExpenseEffect(
  map: Map<string, MutableTotals>,
  entry: ExpenseLedgerEntry,
  direction: 1 | -1,
): void {
  const sharesSum = sumPaise(
    entry.shares.map((s) => s.amountPaise),
    `expense ${entry.id} shares`,
  );
  if (sharesSum !== entry.amountPaise) {
    throw createUnprocessableError(
      `Expense ${entry.id} shares (${String(sharesSum)}) do not reconcile to amount (${String(entry.amountPaise)})`,
      ERROR_CODES.SPLIT_RECONCILIATION_FAILED,
    );
  }

  const payer = ensureMember(map, entry.payerId);
  if (direction === 1) {
    payer.paidPaise = safeAddPaise(payer.paidPaise, entry.amountPaise, 'paidPaise');
    payer.netPaise = safeAddPaise(payer.netPaise, entry.amountPaise, 'netPaise');
  } else {
    payer.paidPaise = subtractPaise(payer.paidPaise, entry.amountPaise, 'paidPaise');
    payer.netPaise = subtractPaise(payer.netPaise, entry.amountPaise, 'netPaise');
  }

  for (const share of entry.shares) {
    const member = ensureMember(map, share.userId);
    if (direction === 1) {
      member.owedPaise = safeAddPaise(member.owedPaise, share.amountPaise, 'owedPaise');
      member.netPaise = subtractPaise(member.netPaise, share.amountPaise, 'netPaise');
    } else {
      member.owedPaise = subtractPaise(member.owedPaise, share.amountPaise, 'owedPaise');
      member.netPaise = safeAddPaise(member.netPaise, share.amountPaise, 'netPaise');
    }
  }
}

function applySettlementEffect(
  map: Map<string, MutableTotals>,
  entry: SettlementLedgerEntry,
  direction: 1 | -1,
): void {
  const fromMember = ensureMember(map, entry.fromUserId);
  const toMember = ensureMember(map, entry.toUserId);

  if (direction === 1) {
    fromMember.settledOutPaise = safeAddPaise(
      fromMember.settledOutPaise,
      entry.amountPaise,
      'settledOutPaise',
    );
    fromMember.netPaise = safeAddPaise(fromMember.netPaise, entry.amountPaise, 'netPaise');

    toMember.settledInPaise = safeAddPaise(
      toMember.settledInPaise,
      entry.amountPaise,
      'settledInPaise',
    );
    toMember.netPaise = subtractPaise(toMember.netPaise, entry.amountPaise, 'netPaise');
  } else {
    fromMember.settledOutPaise = subtractPaise(
      fromMember.settledOutPaise,
      entry.amountPaise,
      'settledOutPaise',
    );
    fromMember.netPaise = subtractPaise(fromMember.netPaise, entry.amountPaise, 'netPaise');

    toMember.settledInPaise = subtractPaise(
      toMember.settledInPaise,
      entry.amountPaise,
      'settledInPaise',
    );
    toMember.netPaise = safeAddPaise(toMember.netPaise, entry.amountPaise, 'netPaise');
  }
}

export function foldLedger(
  entries: readonly LedgerEntry[],
  memberIds: readonly string[] = [],
): LedgerFoldResult {
  const map = new Map<string, MutableTotals>();
  for (const memberId of memberIds) {
    ensureMember(map, memberId);
  }

  const entriesById = new Map<string, LedgerEntry>();
  for (const entry of entries) {
    if (entriesById.has(entry.id)) {
      throw createUnprocessableError(
        `Duplicate ledger entry ID: ${entry.id}`,
        ERROR_CODES.CONFLICT,
      );
    }
    entriesById.set(entry.id, entry);
  }

  const reversedSet = new Set<string>();

  for (const entry of entries) {
    switch (entry.type) {
      case 'expense':
        applyExpenseEffect(map, entry, 1);
        break;
      case 'settlement':
        applySettlementEffect(map, entry, 1);
        break;
      case 'reversal': {
        const target = entriesById.get(entry.reversesEntryId);
        if (target === undefined) {
          throw createUnprocessableError(
            `Reversal ${entry.id} references missing entry ${entry.reversesEntryId}`,
          );
        }
        if (target.type === 'reversal') {
          throw createUnprocessableError(
            `Reversal ${entry.id} cannot reverse another reversal (${target.id})`,
          );
        }
        if (reversedSet.has(target.id)) {
          throw createUnprocessableError(
            `Entry ${target.id} is reversed more than once`,
            ERROR_CODES.ALREADY_REVERSED,
          );
        }
        reversedSet.add(target.id);
        if (target.type === 'expense') {
          applyExpenseEffect(map, target, -1);
        } else {
          applySettlementEffect(map, target, -1);
        }
        break;
      }
    }
  }

  const balances: Record<string, number> = {};
  const memberTotals: Record<string, MemberBalance> = {};
  for (const [userId, totals] of map.entries()) {
    balances[userId] = totals.netPaise;
    memberTotals[userId] = {
      userId,
      paidPaise: totals.paidPaise,
      owedPaise: totals.owedPaise,
      settledOutPaise: totals.settledOutPaise,
      settledInPaise: totals.settledInPaise,
      netPaise: totals.netPaise,
    };
  }

  return {
    balances,
    memberTotals,
    reversedEntryIds: [...reversedSet],
  };
}
