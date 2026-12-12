import { createUnprocessableError } from './errors';
import { assertSafeInt, safeAddPaise } from './money';
import type { SimplifiedTransfer } from './schemas';

interface Party {
  readonly userId: string;
  amount: number;
}

function comparePartiesDesc(a: Party, b: Party): number {
  if (a.amount !== b.amount) {
    return b.amount - a.amount;
  }
  return a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0;
}

/**
 * Greedy min-cash-flow simplification with deterministic tie-breaks (largest amount
 * descending, then userId ascending).
 *
 * Note: Finding the globally minimum number of transfers for an arbitrary zero-sum
 * balance vector is NP-hard (reducible from 3-Partition / subset sum). This greedy
 * algorithm is NOT guaranteed globally minimal in all graphs, but it is deterministic
 * and always produces non-negative transfers that zero out every member's balance.
 */
export function simplifyDebts(
  balances: Readonly<Record<string, number>>,
): SimplifiedTransfer[] {
  const creditors: Party[] = [];
  const debtors: Party[] = [];
  let sum = 0;

  for (const [userId, netPaise] of Object.entries(balances)) {
    assertSafeInt(netPaise, `balance for ${userId}`);
    sum = safeAddPaise(sum, netPaise, 'balances sum');
    if (netPaise > 0) {
      creditors.push({ userId, amount: netPaise });
    } else if (netPaise < 0) {
      debtors.push({ userId, amount: -netPaise });
    }
  }

  if (sum !== 0) {
    throw createUnprocessableError(
      `Cannot simplify non-zero-sum balances (sum = ${String(sum)} paise)`,
    );
  }

  const transfers: SimplifiedTransfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(comparePartiesDesc);
    debtors.sort(comparePartiesDesc);

    const topCreditor = creditors[0];
    const topDebtor = debtors[0];
    if (topCreditor === undefined || topDebtor === undefined) {
      break;
    }

    const amountPaise = Math.min(topCreditor.amount, topDebtor.amount);
    transfers.push({
      fromUserId: topDebtor.userId,
      toUserId: topCreditor.userId,
      amountPaise,
    });

    topCreditor.amount -= amountPaise;
    topDebtor.amount -= amountPaise;

    if (topCreditor.amount === 0) {
      creditors.shift();
    }
    if (topDebtor.amount === 0) {
      debtors.shift();
    }
  }

  return transfers;
}
