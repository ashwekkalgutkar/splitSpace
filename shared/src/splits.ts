import { BASIS_POINTS_TOTAL, ERROR_CODES } from './constants';
import { createUnprocessableError } from './errors';
import { assertNonNegativePaise, assertSafeInt, assertWithinSingleAmountLimit, sumPaise } from './money';
import type { MaterializedShare, SplitDefinition } from './schemas';

interface WeightedParticipant {
  readonly userId: string;
  readonly weight: number;
  readonly orderIndex: number;
}

function buildOrderLookup(
  orderedMemberIds?: readonly string[],
): ReadonlyMap<string, number> | null {
  if (orderedMemberIds === undefined) {
    return null;
  }
  const map = new Map<string, number>();
  orderedMemberIds.forEach((memberId, index) => {
    if (map.has(memberId)) {
      throw createUnprocessableError(
        `Duplicate member ID in member order: ${memberId}`,
        ERROR_CODES.INVALID_MEMBER,
      );
    }
    map.set(memberId, index);
  });
  return map;
}

function assertUniqueParticipants(
  userIds: readonly string[],
  orderLookup: ReadonlyMap<string, number> | null,
): void {
  const seen = new Set<string>();
  for (const userId of userIds) {
    if (seen.has(userId)) {
      throw createUnprocessableError(
        `Duplicate participant in split: ${userId}`,
        ERROR_CODES.SPLIT_RECONCILIATION_FAILED,
      );
    }
    seen.add(userId);
    if (orderLookup !== null && !orderLookup.has(userId)) {
      throw createUnprocessableError(
        `Split participant ${userId} is not a current group member`,
        ERROR_CODES.INVALID_MEMBER,
      );
    }
  }
}

/**
 * Largest-remainder allocation using BigInt division so arbitrary weights and
 * totals up to MAX_AMOUNT_PAISE never lose precision or overflow 2^53.
 */
function allocateByLargestRemainder(
  totalPaise: number,
  participants: readonly WeightedParticipant[],
): MaterializedShare[] {
  if (participants.length === 0) {
    throw createUnprocessableError(
      'Split requires at least one participant',
      ERROR_CODES.SPLIT_RECONCILIATION_FAILED,
    );
  }

  let totalWeightBig = 0n;
  for (const p of participants) {
    assertSafeInt(p.weight, 'split weight');
    if (p.weight < 0) {
      throw createUnprocessableError(
        'Split weights cannot be negative',
        ERROR_CODES.SPLIT_RECONCILIATION_FAILED,
      );
    }
    totalWeightBig += BigInt(p.weight);
  }

  if (totalWeightBig <= 0n) {
    throw createUnprocessableError(
      'Total split weight must be positive',
      ERROR_CODES.SPLIT_RECONCILIATION_FAILED,
    );
  }

  const totalBig = BigInt(totalPaise);
  const items = participants.map((p) => {
    const numerator = totalBig * BigInt(p.weight);
    const base = Number(numerator / totalWeightBig);
    const remainder = numerator % totalWeightBig;
    return {
      userId: p.userId,
      orderIndex: p.orderIndex,
      amountPaise: base,
      remainder,
    };
  });

  const allocatedBase = sumPaise(
    items.map((item) => item.amountPaise),
    'base split allocation',
  );
  const leftover = totalPaise - allocatedBase;

  const ranked = [...items].sort((a, b) => {
    if (a.remainder !== b.remainder) {
      return a.remainder > b.remainder ? -1 : 1;
    }
    return a.orderIndex - b.orderIndex;
  });

  for (let i = 0; i < leftover; i += 1) {
    const target = ranked[i];
    if (target === undefined) {
      throw createUnprocessableError(
        'Internal split allocation failure',
        ERROR_CODES.SPLIT_RECONCILIATION_FAILED,
      );
    }
    target.amountPaise += 1;
  }

  // Output in deterministic stable member order.
  const ordered = [...items].sort((a, b) => a.orderIndex - b.orderIndex);
  return ordered.map((item) => ({
    userId: item.userId,
    amountPaise: item.amountPaise,
  }));
}

export function allocateSplit(
  totalPaise: number,
  split: SplitDefinition,
  orderedMemberIds?: readonly string[],
): MaterializedShare[] {
  assertWithinSingleAmountLimit(totalPaise, 'totalPaise');
  const orderLookup = buildOrderLookup(orderedMemberIds);

  switch (split.mode) {
    case 'equal': {
      assertUniqueParticipants(split.participantIds, orderLookup);
      const weighted: WeightedParticipant[] = split.participantIds.map((userId, idx) => ({
        userId,
        weight: 1,
        orderIndex: orderLookup?.get(userId) ?? idx,
      }));
      return allocateByLargestRemainder(totalPaise, weighted);
    }

    case 'exact': {
      const userIds = split.shares.map((s) => s.userId);
      assertUniqueParticipants(userIds, orderLookup);
      const indexed = split.shares.map((share, idx) => {
        assertNonNegativePaise(share.amountPaise, `exact share for ${share.userId}`);
        return {
          userId: share.userId,
          amountPaise: share.amountPaise,
          orderIndex: orderLookup?.get(share.userId) ?? idx,
        };
      });
      const exactTotal = sumPaise(
        indexed.map((s) => s.amountPaise),
        'exact shares total',
      );
      if (exactTotal !== totalPaise) {
        throw createUnprocessableError(
          `Exact shares sum to ${String(exactTotal)} paise, expected ${String(totalPaise)} paise`,
          ERROR_CODES.SPLIT_RECONCILIATION_FAILED,
        );
      }
      return [...indexed]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map(({ userId, amountPaise }) => ({ userId, amountPaise }));
    }

    case 'percent': {
      const userIds = split.shares.map((s) => s.userId);
      assertUniqueParticipants(userIds, orderLookup);
      let totalBps = 0;
      const weighted: WeightedParticipant[] = split.shares.map((share, idx) => {
        assertSafeInt(share.basisPoints, `basisPoints for ${share.userId}`);
        if (share.basisPoints < 0 || share.basisPoints > BASIS_POINTS_TOTAL) {
          throw createUnprocessableError(
            `basisPoints for ${share.userId} must be between 0 and ${String(BASIS_POINTS_TOTAL)}`,
            ERROR_CODES.SPLIT_RECONCILIATION_FAILED,
          );
        }
        totalBps += share.basisPoints;
        return {
          userId: share.userId,
          weight: share.basisPoints,
          orderIndex: orderLookup?.get(share.userId) ?? idx,
        };
      });
      if (totalBps !== BASIS_POINTS_TOTAL) {
        throw createUnprocessableError(
          `Percent split basis points sum to ${String(totalBps)}, expected ${String(BASIS_POINTS_TOTAL)}`,
          ERROR_CODES.SPLIT_RECONCILIATION_FAILED,
        );
      }
      return allocateByLargestRemainder(totalPaise, weighted);
    }

    case 'shares': {
      const userIds = split.shares.map((s) => s.userId);
      assertUniqueParticipants(userIds, orderLookup);
      const weighted: WeightedParticipant[] = split.shares.map((share, idx) => {
        assertSafeInt(share.weight, `weight for ${share.userId}`);
        if (share.weight < 1) {
          throw createUnprocessableError(
            `Weight for ${share.userId} must be at least 1`,
            ERROR_CODES.SPLIT_RECONCILIATION_FAILED,
          );
        }
        return {
          userId: share.userId,
          weight: share.weight,
          orderIndex: orderLookup?.get(share.userId) ?? idx,
        };
      });
      return allocateByLargestRemainder(totalPaise, weighted);
    }
  }
}
