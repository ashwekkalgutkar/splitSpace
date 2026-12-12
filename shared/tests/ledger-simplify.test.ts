import fc from 'fast-check';

import {
  CURRENCY_CODE,
  DomainError,
  ERROR_CODES,
  MAX_AMOUNT_PAISE,
  allocateSplit,
  foldLedger,
  simplifyDebts,
  type ExpenseLedgerEntry,
  type LedgerEntry,
  type ReversalLedgerEntry,
  type SettlementLedgerEntry,
} from '../src';

describe('foldLedger and simplifyDebts unit tests', () => {
  const members = ['alice', 'bob', 'charlie'] as const;

  const expense1: ExpenseLedgerEntry = {
    id: 'exp-1',
    type: 'expense',
    groupId: 'grp-1',
    currency: CURRENCY_CODE,
    date: '2026-01-10',
    payerId: 'alice',
    amountPaise: 10_000,
    split: { mode: 'equal', participantIds: ['alice', 'bob', 'charlie'] },
    shares: allocateSplit(10_000, { mode: 'equal', participantIds: ['alice', 'bob', 'charlie'] }),
    description: 'Groceries',
    category: 'groceries',
    createdBy: 'alice',
    createdAt: '2026-01-10T10:00:00.000Z',
  };

  const settlement1: SettlementLedgerEntry = {
    id: 'set-1',
    type: 'settlement',
    groupId: 'grp-1',
    currency: CURRENCY_CODE,
    date: '2026-01-11',
    fromUserId: 'bob',
    toUserId: 'alice',
    amountPaise: 3333,
    createdBy: 'bob',
    createdAt: '2026-01-11T10:00:00.000Z',
  };

  test('folds expenses, settlements, and reversals accurately', () => {
    const afterExpense = foldLedger([expense1], members);
    expect(afterExpense.balances).toEqual({
      alice: 6666,
      bob: -3333,
      charlie: -3333,
    });

    const afterSettlement = foldLedger([expense1, settlement1], members);
    expect(afterSettlement.balances).toEqual({
      alice: 3333,
      bob: 0,
      charlie: -3333,
    });

    const reversalOfExpense: ReversalLedgerEntry = {
      id: 'rev-1',
      type: 'reversal',
      groupId: 'grp-1',
      date: '2026-01-12',
      reversesEntryId: 'exp-1',
      createdBy: 'alice',
      createdAt: '2026-01-12T10:00:00.000Z',
    };

    const afterReversal = foldLedger([expense1, reversalOfExpense], members);
    expect(afterReversal.balances).toEqual({
      alice: 0,
      bob: 0,
      charlie: 0,
    });
    expect(afterReversal.reversedEntryIds).toEqual(['exp-1']);
  });

  test('rejects double reversals and reversing a reversal', () => {
    const rev1: ReversalLedgerEntry = {
      id: 'rev-1',
      type: 'reversal',
      groupId: 'grp-1',
      date: '2026-01-12',
      reversesEntryId: 'exp-1',
      createdBy: 'alice',
      createdAt: '2026-01-12T10:00:00.000Z',
    };
    const rev2: ReversalLedgerEntry = {
      id: 'rev-2',
      type: 'reversal',
      groupId: 'grp-1',
      date: '2026-01-13',
      reversesEntryId: 'exp-1',
      createdBy: 'alice',
      createdAt: '2026-01-13T10:00:00.000Z',
    };

    try {
      foldLedger([expense1, rev1, rev2], members);
      throw new Error('Expected failure');
    } catch (err) {
      expect(err).toBeInstanceOf(DomainError);
      expect((err as DomainError).code).toBe(ERROR_CODES.ALREADY_REVERSED);
    }

    const revOfRev: ReversalLedgerEntry = {
      id: 'rev-of-rev',
      type: 'reversal',
      groupId: 'grp-1',
      date: '2026-01-13',
      reversesEntryId: 'rev-1',
      createdBy: 'alice',
      createdAt: '2026-01-13T10:00:00.000Z',
    };
    expect(() => foldLedger([expense1, rev1, revOfRev], members)).toThrow(DomainError);
  });

  test('simplifies balances deterministically and zeroes out all balances', () => {
    const transfers = simplifyDebts({ alice: 6666, bob: -3333, charlie: -3333 });
    expect(transfers).toEqual([
      { fromUserId: 'bob', toUserId: 'alice', amountPaise: 3333 },
      { fromUserId: 'charlie', toUserId: 'alice', amountPaise: 3333 },
    ]);
  });
});

describe('foldLedger and simplifyDebts property tests', () => {
  test('conserves zero-sum balances, restores balances on reversal, and simplification zeroes balances', () => {
    const memberCountArb = fc.integer({ min: 2, max: 15 });

    const scenarioArb = memberCountArb.chain((count) => {
      const members = Array.from({ length: count }, (_, idx) => `u_${String(idx).padStart(2, '0')}`);
      const txArb = fc.oneof(
        fc.record({
          kind: fc.constant('expense' as const),
          payerIdx: fc.integer({ min: 0, max: count - 1 }),
          amountPaise: fc.oneof(
            fc.constant(1),
            fc.constant(MAX_AMOUNT_PAISE),
            fc.integer({ min: 1, max: 500_000 }),
          ),
          participantFlags: fc.array(fc.boolean(), { minLength: count, maxLength: count }),
        }),
        fc.record({
          kind: fc.constant('settlement' as const),
          fromIdx: fc.integer({ min: 0, max: count - 1 }),
          toIdx: fc.integer({ min: 0, max: count - 1 }),
          amountPaise: fc.integer({ min: 1, max: 500_000 }),
        }),
      );
      return fc.record({
        members: fc.constant(members),
        txs: fc.array(txArb, { minLength: 1, maxLength: 30 }),
        reverseMask: fc.array(fc.boolean(), { minLength: 30, maxLength: 30 }),
      });
    });

    fc.assert(
      fc.property(scenarioArb, ({ members, txs, reverseMask }) => {
        const baseEntries: LedgerEntry[] = [];
        txs.forEach((tx, idx) => {
          if (tx.kind === 'expense') {
            const payerId = members[tx.payerIdx] ?? members[0] ?? 'u_00';
            const selected = members.filter((_, mIdx) => tx.participantFlags[mIdx] === true);
            const participantIds = selected.length > 0 ? selected : [payerId];
            const split = { mode: 'equal' as const, participantIds };
            baseEntries.push({
              id: `e_${String(idx)}`,
              type: 'expense',
              groupId: 'g1',
              currency: CURRENCY_CODE,
              date: '2026-03-10',
              payerId,
              amountPaise: tx.amountPaise,
              split,
              shares: allocateSplit(tx.amountPaise, split, members),
              description: 'tx',
              category: 'other',
              createdBy: payerId,
              createdAt: '2026-03-10T00:00:00.000Z',
            });
          } else if (tx.fromIdx !== tx.toIdx) {
            const fromUserId = members[tx.fromIdx] ?? 'u_00';
            const toUserId = members[tx.toIdx] ?? 'u_01';
            baseEntries.push({
              id: `e_${String(idx)}`,
              type: 'settlement',
              groupId: 'g1',
              currency: CURRENCY_CODE,
              date: '2026-03-10',
              fromUserId,
              toUserId,
              amountPaise: tx.amountPaise,
              createdBy: fromUserId,
              createdAt: '2026-03-10T00:00:00.000Z',
            });
          }
        });

        const keptEntries: LedgerEntry[] = [];
        const withReversals: LedgerEntry[] = [...baseEntries];

        baseEntries.forEach((entry, idx) => {
          if (reverseMask[idx] === true) {
            withReversals.push({
              id: `r_${String(idx)}`,
              type: 'reversal',
              groupId: 'g1',
              date: '2026-03-11',
              reversesEntryId: entry.id,
              createdBy: entry.createdBy,
              createdAt: '2026-03-11T00:00:00.000Z',
            });
          } else {
            keptEntries.push(entry);
          }
        });

        const foldedWithReversals = foldLedger(withReversals, members);
        const foldedWithoutReversed = foldLedger(keptEntries, members);

        expect(foldedWithReversals.balances).toEqual(foldedWithoutReversed.balances);

        const totalBalance = Object.values(foldedWithReversals.balances).reduce(
          (acc, v) => acc + v,
          0,
        );
        expect(totalBalance).toBe(0);

        const transfers = simplifyDebts(foldedWithReversals.balances);
        const transfersAgain = simplifyDebts(foldedWithReversals.balances);
        expect(transfers).toEqual(transfersAgain);

        const residual: Record<string, number> = { ...foldedWithReversals.balances };
        for (const t of transfers) {
          expect(t.amountPaise).toBeGreaterThan(0);
          expect(t.fromUserId).not.toBe(t.toUserId);
          residual[t.fromUserId] = (residual[t.fromUserId] ?? 0) + t.amountPaise;
          residual[t.toUserId] = (residual[t.toUserId] ?? 0) - t.amountPaise;
        }
        for (const bal of Object.values(residual)) {
          expect(bal).toBe(0);
        }
      }),
      { numRuns: 100 },
    );
  });
});
