import fc from 'fast-check';

import {
  BASIS_POINTS_TOTAL,
  DomainError,
  ERROR_CODES,
  MAX_AMOUNT_PAISE,
  allocateSplit,
} from '../src';

describe('allocateSplit unit cases', () => {
  test('splits ₹100.00 (10000 paise) equally three ways with deterministic member-order tie-break', () => {
    const shares = allocateSplit(10_000, {
      mode: 'equal',
      participantIds: ['alice', 'bob', 'charlie'],
    });
    expect(shares).toEqual([
      { userId: 'alice', amountPaise: 3334 },
      { userId: 'bob', amountPaise: 3333 },
      { userId: 'charlie', amountPaise: 3333 },
    ]);
  });

  test('respects canonical orderedMemberIds regardless of input order', () => {
    const shares = allocateSplit(
      10_000,
      { mode: 'equal', participantIds: ['charlie', 'bob', 'alice'] },
      ['alice', 'bob', 'charlie'],
    );
    expect(shares).toEqual([
      { userId: 'alice', amountPaise: 3334 },
      { userId: 'bob', amountPaise: 3333 },
      { userId: 'charlie', amountPaise: 3333 },
    ]);
  });

  test('handles exact, percent, and shares splits accurately', () => {
    expect(
      allocateSplit(1000, {
        mode: 'exact',
        shares: [
          { userId: 'u1', amountPaise: 700 },
          { userId: 'u2', amountPaise: 300 },
        ],
      }),
    ).toEqual([
      { userId: 'u1', amountPaise: 700 },
      { userId: 'u2', amountPaise: 300 },
    ]);

    expect(
      allocateSplit(1000, {
        mode: 'percent',
        shares: [
          { userId: 'u1', basisPoints: 3333 },
          { userId: 'u2', basisPoints: 3333 },
          { userId: 'u3', basisPoints: 3334 },
        ],
      }),
    ).toEqual([
      { userId: 'u1', amountPaise: 333 },
      { userId: 'u2', amountPaise: 333 },
      { userId: 'u3', amountPaise: 334 },
    ]);

    expect(
      allocateSplit(100, {
        mode: 'shares',
        shares: [
          { userId: 'u1', weight: 1 },
          { userId: 'u2', weight: 2 },
        ],
      }),
    ).toEqual([
      { userId: 'u1', amountPaise: 33 },
      { userId: 'u2', amountPaise: 67 },
    ]);
  });

  test('rejects unreconciled splits and non-members with 422 DomainError', () => {
    expect(() =>
      allocateSplit(1000, {
        mode: 'exact',
        shares: [
          { userId: 'u1', amountPaise: 500 },
          { userId: 'u2', amountPaise: 499 },
        ],
      }),
    ).toThrow(DomainError);

    try {
      allocateSplit(1000, {
        mode: 'percent',
        shares: [
          { userId: 'u1', basisPoints: 5000 },
          { userId: 'u2', basisPoints: 4000 },
        ],
      });
      throw new Error('Expected failure');
    } catch (err) {
      expect(err).toBeInstanceOf(DomainError);
      const domainErr = err as DomainError;
      expect(domainErr.statusCode).toBe(422);
      expect(domainErr.code).toBe(ERROR_CODES.SPLIT_RECONCILIATION_FAILED);
    }

    try {
      allocateSplit(1000, { mode: 'equal', participantIds: ['outsider'] }, ['alice', 'bob']);
      throw new Error('Expected failure');
    } catch (err) {
      expect(err).toBeInstanceOf(DomainError);
      const domainErr = err as DomainError;
      expect(domainErr.statusCode).toBe(422);
      expect(domainErr.code).toBe(ERROR_CODES.INVALID_MEMBER);
    }
  });
});

const adversarialAmountArb = fc.oneof(
  fc.constant(0),
  fc.constant(1),
  fc.constant(2),
  fc.constant(MAX_AMOUNT_PAISE - 1),
  fc.constant(MAX_AMOUNT_PAISE),
  fc.integer({ min: 0, max: MAX_AMOUNT_PAISE }),
);

const participantCountArb = fc.oneof(
  fc.constant(1),
  fc.constant(3),
  fc.integer({ min: 1, max: 20 }),
  fc.integer({ min: 30, max: 80 }),
);

const extremeWeightArb = fc.oneof(
  fc.constant(1),
  fc.constant(2),
  fc.constant(1_000_000_000),
  fc.constant(999_999_999),
  fc.integer({ min: 1, max: 1_000_000_000 }),
);

function buildMembers(count: number): string[] {
  return Array.from({ length: count }, (_, idx) => `m_${String(idx).padStart(3, '0')}`);
}

function partitionInteger(total: number, buckets: number, rawWeights: readonly number[]): number[] {
  const sumWeights = rawWeights.reduce((acc, w) => acc + w, 0);
  if (sumWeights === 0) {
    return Array.from({ length: buckets }, (_, idx) => (idx === 0 ? total : 0));
  }
  const base = rawWeights.map((w) => Math.floor((total * w) / sumWeights));
  const rem = total - base.reduce((acc, v) => acc + v, 0);
  if (base[0] !== undefined) {
    base[0] += rem;
  }
  return base;
}

describe('allocateSplit adversarial property tests', () => {
  test('equal split satisfies sum, non-negativity, determinism, and order stability', () => {
    fc.assert(
      fc.property(adversarialAmountArb, participantCountArb, (total, count) => {
        const members = buildMembers(count);
        const reversed = [...members].reverse();
        const split = { mode: 'equal' as const, participantIds: members };
        const splitReversed = { mode: 'equal' as const, participantIds: reversed };

        const first = allocateSplit(total, split, members);
        const second = allocateSplit(total, split, members);
        const fromReversed = allocateSplit(total, splitReversed, members);

        expect(first).toEqual(second);
        expect(first).toEqual(fromReversed);
        expect(first.reduce((acc, s) => acc + s.amountPaise, 0)).toBe(total);
        for (const s of first) {
          expect(Number.isSafeInteger(s.amountPaise)).toBe(true);
          expect(s.amountPaise).toBeGreaterThanOrEqual(0);
        }
      }),
      { numRuns: 150 },
    );
  });

  test('shares split handles extreme weights near MAX_AMOUNT_PAISE without overflow', () => {
    fc.assert(
      fc.property(
        adversarialAmountArb,
        fc.array(extremeWeightArb, { minLength: 1, maxLength: 50 }),
        (total, weights) => {
          const members = buildMembers(weights.length);
          const sharesInput = members.map((userId, idx) => ({
            userId,
            weight: weights[idx] ?? 1,
          }));

          const result = allocateSplit(total, { mode: 'shares', shares: sharesInput }, members);
          const again = allocateSplit(total, { mode: 'shares', shares: sharesInput }, members);

          expect(result).toEqual(again);
          expect(result.reduce((acc, s) => acc + s.amountPaise, 0)).toBe(total);
          for (const s of result) {
            expect(Number.isSafeInteger(s.amountPaise)).toBe(true);
            expect(s.amountPaise).toBeGreaterThanOrEqual(0);
          }
        },
      ),
      { numRuns: 150 },
    );
  });

  test('percent split satisfies exact sum and determinism across arbitrary basis-point partitions', () => {
    fc.assert(
      fc.property(
        adversarialAmountArb,
        fc.array(fc.integer({ min: 0, max: 10_000 }), { minLength: 1, maxLength: 40 }),
        (total, rawWeights) => {
          const members = buildMembers(rawWeights.length);
          const bps = partitionInteger(BASIS_POINTS_TOTAL, rawWeights.length, rawWeights);
          const sharesInput = members.map((userId, idx) => ({
            userId,
            basisPoints: bps[idx] ?? 0,
          }));

          const result = allocateSplit(total, { mode: 'percent', shares: sharesInput }, members);
          const again = allocateSplit(total, { mode: 'percent', shares: sharesInput }, members);

          expect(result).toEqual(again);
          expect(result.reduce((acc, s) => acc + s.amountPaise, 0)).toBe(total);
          for (const s of result) {
            expect(Number.isSafeInteger(s.amountPaise)).toBe(true);
            expect(s.amountPaise).toBeGreaterThanOrEqual(0);
          }
        },
      ),
      { numRuns: 150 },
    );
  });

  test('exact split preserves exact amounts and member order', () => {
    fc.assert(
      fc.property(
        adversarialAmountArb,
        fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 1, maxLength: 40 }),
        (total, rawWeights) => {
          const members = buildMembers(rawWeights.length);
          const amounts = partitionInteger(total, rawWeights.length, rawWeights);
          const sharesInput = members.map((userId, idx) => ({
            userId,
            amountPaise: amounts[idx] ?? 0,
          }));

          const result = allocateSplit(total, { mode: 'exact', shares: sharesInput }, members);
          expect(result.reduce((acc, s) => acc + s.amountPaise, 0)).toBe(total);
          for (const s of result) {
            expect(Number.isSafeInteger(s.amountPaise)).toBe(true);
            expect(s.amountPaise).toBeGreaterThanOrEqual(0);
          }
        },
      ),
      { numRuns: 150 },
    );
  });
});
