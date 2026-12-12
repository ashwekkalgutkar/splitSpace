import {
  createExpenseInputSchema,
  createRecurringBillInputSchema,
  createSettlementInputSchema,
  expenseListQuerySchema,
} from '../src';

describe('strict zod schemas', () => {
  test('rejects unknown keys and operator-injection keys on inputs and queries', () => {
    const unknownKeyExpense = createExpenseInputSchema.safeParse({
      payerId: 'u1',
      amountPaise: 5000,
      description: 'Milk',
      category: 'groceries',
      date: '2026-03-01',
      split: { mode: 'equal', participantIds: ['u1', 'u2'] },
      extraField: 'should-fail',
    });
    expect(unknownKeyExpense.success).toBe(false);

    const dollarIdExpense = createExpenseInputSchema.safeParse({
      payerId: '$ne',
      amountPaise: 5000,
      description: 'Milk',
      category: 'groceries',
      date: '2026-03-01',
      split: { mode: 'equal', participantIds: ['u1', 'u2'] },
    });
    expect(dollarIdExpense.success).toBe(false);

    const badQuery = expenseListQuerySchema.safeParse({
      payerId: 'u1',
      sortBy: 'amountPaise',
    });
    expect(badQuery.success).toBe(false);

    const validQuery = expenseListQuerySchema.parse({
      payerId: 'u1',
      category: 'groceries',
      from: '2026-01-01',
      to: '2026-01-31',
      includeVoided: 'true',
      limit: '25',
    });
    expect(validQuery.includeVoided).toBe(true);
    expect(validQuery.limit).toBe(25);
  });

  test('validates settlement distinct members and recurring cadence rules', () => {
    const sameUser = createSettlementInputSchema.safeParse({
      fromUserId: 'u1',
      toUserId: 'u1',
      amountPaise: 100,
      date: '2026-03-01',
    });
    expect(sameUser.success).toBe(false);

    const monthlyWithoutDay = createRecurringBillInputSchema.safeParse({
      payerId: 'u1',
      amountPaise: 10000,
      description: 'Rent',
      category: 'rent',
      split: { mode: 'equal', participantIds: ['u1', 'u2'] },
      cadence: 'monthly',
      startDate: '2026-03-01',
    });
    expect(monthlyWithoutDay.success).toBe(false);

    const weeklyWithDay = createRecurringBillInputSchema.safeParse({
      payerId: 'u1',
      amountPaise: 1000,
      description: 'Water',
      category: 'utilities',
      split: { mode: 'equal', participantIds: ['u1', 'u2'] },
      cadence: 'weekly',
      dayOfMonth: 5,
      startDate: '2026-03-01',
    });
    expect(weeklyWithDay.success).toBe(false);
  });
});
