import '../config/loadEnvFile';

import { addDaysToCalendarDate, todayInKolkata } from '@splitspace/shared';
import { Types } from 'mongoose';

import { loadEnv } from '../config/env';
import { logError, logInfo } from '../config/logger';
import { connectDatabase, disconnectDatabase } from '../db/connection';
import { ActivityModel } from '../models/activity.model';
import { GroupModel } from '../models/group.model';
import { IdempotencyRecordModel } from '../models/idempotencyRecord.model';
import { LedgerEntryModel } from '../models/ledgerEntry.model';
import { RecurringBillModel } from '../models/recurringBill.model';
import { RecurringMaterializationModel } from '../models/recurringMaterialization.model';
import { UserModel } from '../models/user.model';
import { registerUser } from '../services/auth.service';
import { createExpense, replaceExpense, voidExpense } from '../services/expense.service';
import { createGroup, joinGroupByInviteCode } from '../services/group.service';
import { createRecurringBill, materializeGroupRecurringBills } from '../services/recurring.service';
import { createSettlement } from '../services/settlement.service';

export const DEMO_USER_CREDENTIALS = {
  email: 'demo@splitspace.in',
  password: 'splitspace123',
  name: 'Aarav Kulkarni',
} as const;

export interface SeedSummary {
  readonly demoEmail: string;
  readonly groupId: string;
  readonly inviteCode: string;
  readonly expenseCount: number;
}

export async function seedDatabase(options: { readonly reset?: boolean } = {}): Promise<SeedSummary> {
  if (options.reset !== false) {
    await Promise.all([
      UserModel.deleteMany({}),
      GroupModel.deleteMany({}),
      LedgerEntryModel.collection.deleteMany({}),
      ActivityModel.deleteMany({}),
      RecurringBillModel.deleteMany({}),
      RecurringMaterializationModel.deleteMany({}),
      IdempotencyRecordModel.deleteMany({}),
    ]);
  }

  const aarav = await registerUser(DEMO_USER_CREDENTIALS);
  const ananya = await registerUser({
    name: 'Ananya Sharma',
    email: 'ananya@splitspace.in',
    password: 'splitspace123',
  });
  const rohan = await registerUser({
    name: 'Rohan Nair',
    email: 'rohan@splitspace.in',
    password: 'splitspace123',
  });
  const meera = await registerUser({
    name: 'Meera Joshi',
    email: 'meera@splitspace.in',
    password: 'splitspace123',
  });

  const aaravId = new Types.ObjectId(aarav.id);
  const ananyaId = new Types.ObjectId(ananya.id);
  const rohanId = new Types.ObjectId(rohan.id);
  const meeraId = new Types.ObjectId(meera.id);

  const createdGroup = await createGroup(aaravId, { name: 'Flat 4B, Indiranagar' });
  const groupId = new Types.ObjectId(createdGroup.id);

  await joinGroupByInviteCode(ananyaId, createdGroup.inviteCode);
  await joinGroupByInviteCode(rohanId, createdGroup.inviteCode);
  await joinGroupByInviteCode(meeraId, createdGroup.inviteCode);

  const allFour = [aarav.id, ananya.id, rohan.id, meera.id];
  const today = todayInKolkata();
  const d = (offsetDays: number) => addDaysToCalendarDate(today, offsetDays);

  const expensesSeed = [
    {
      key: 'seed-exp-01',
      actor: aaravId,
      input: {
        payerId: aarav.id,
        amountPaise: 32_00_000,
        description: 'Monthly House Rent (Month 1)',
        category: 'rent' as const,
        date: d(-85),
        split: { mode: 'equal' as const, participantIds: allFour },
      },
    },
    {
      key: 'seed-exp-02',
      actor: ananyaId,
      input: {
        payerId: ananya.id,
        amountPaise: 2_85_400,
        description: 'BigBasket Weekly Groceries',
        category: 'groceries' as const,
        date: d(-80),
        split: { mode: 'equal' as const, participantIds: allFour },
      },
    },
    {
      key: 'seed-exp-03',
      actor: rohanId,
      input: {
        payerId: rohan.id,
        amountPaise: 3_42_000,
        description: 'BESCOM Electricity Bill',
        category: 'utilities' as const,
        date: d(-72),
        split: { mode: 'equal' as const, participantIds: allFour },
      },
    },
    {
      key: 'seed-exp-04',
      actor: meeraId,
      input: {
        payerId: meera.id,
        amountPaise: 1_96_000,
        description: 'Filter Coffee & Kitchen Supplies',
        category: 'household' as const,
        date: d(-64),
        split: {
          mode: 'shares' as const,
          shares: [
            { userId: aarav.id, weight: 2 },
            { userId: ananya.id, weight: 1 },
            { userId: rohan.id, weight: 1 },
            { userId: meera.id, weight: 2 },
          ],
        },
      },
    },
    {
      key: 'seed-exp-05',
      actor: aaravId,
      input: {
        payerId: aarav.id,
        amountPaise: 32_00_000,
        description: 'Monthly House Rent (Month 2)',
        category: 'rent' as const,
        date: d(-55),
        split: { mode: 'equal' as const, participantIds: allFour },
      },
    },
    {
      key: 'seed-exp-06',
      actor: ananyaId,
      input: {
        payerId: ananya.id,
        amountPaise: 2_48_500,
        description: 'Sunday Brunch at Third Wave',
        category: 'dining' as const,
        date: d(-48),
        split: {
          mode: 'exact' as const,
          shares: [
            { userId: aarav.id, amountPaise: 72_000 },
            { userId: ananya.id, amountPaise: 65_000 },
            { userId: rohan.id, amountPaise: 58_500 },
            { userId: meera.id, amountPaise: 53_000 },
          ],
        },
      },
    },
    {
      key: 'seed-exp-07',
      actor: rohanId,
      input: {
        payerId: rohan.id,
        amountPaise: 1_45_000,
        description: 'Plumber & Kitchen Sink Tap Fix',
        category: 'maintenance' as const,
        date: d(-38),
        split: { mode: 'equal' as const, participantIds: allFour },
        receiptNote: 'Paid in cash to Raju plumber',
      },
    },
    {
      key: 'seed-exp-08',
      actor: meeraId,
      input: {
        payerId: meera.id,
        amountPaise: 3_12_300,
        description: 'Fresh Vegetables & Dairy',
        category: 'groceries' as const,
        date: d(-26),
        split: {
          mode: 'percent' as const,
          shares: [
            { userId: aarav.id, basisPoints: 2500 },
            { userId: ananya.id, basisPoints: 2500 },
            { userId: rohan.id, basisPoints: 2500 },
            { userId: meera.id, basisPoints: 2500 },
          ],
        },
      },
    },
    {
      key: 'seed-exp-09',
      actor: aaravId,
      input: {
        payerId: aarav.id,
        amountPaise: 32_00_000,
        description: 'Monthly House Rent (Current)',
        category: 'rent' as const,
        date: d(-14),
        split: { mode: 'equal' as const, participantIds: allFour },
      },
    },
    {
      key: 'seed-exp-10',
      actor: ananyaId,
      input: {
        payerId: ananya.id,
        amountPaise: 99_900,
        description: 'Wrong duplicate gas cylinder entry',
        category: 'utilities' as const,
        date: d(-10),
        split: { mode: 'equal' as const, participantIds: allFour },
      },
    },
    {
      key: 'seed-exp-11',
      actor: rohanId,
      input: {
        payerId: rohan.id,
        amountPaise: 1_85_000,
        description: 'Dinner & Chai Run',
        category: 'dining' as const,
        date: d(-5),
        split: { mode: 'equal' as const, participantIds: [aarav.id, rohan.id, meera.id] },
      },
    },
  ];

  const createdIds: string[] = [];
  for (const item of expensesSeed) {
    const res = await createExpense(groupId, item.actor, item.key, item.input);
    createdIds.push(res.data.id);
  }

  // Void one erroneous entry and replace another so reversal history is visible in The Khata & Passbook.
  const voidTargetId = createdIds[9];
  if (voidTargetId !== undefined) {
    await voidExpense(
      new Types.ObjectId(voidTargetId),
      ananyaId,
      { reason: 'Duplicate cylinder entry' },
      'seed-void-10',
    );
  }

  const replaceTargetId = createdIds[10];
  if (replaceTargetId !== undefined) {
    await replaceExpense(
      new Types.ObjectId(replaceTargetId),
      rohanId,
      {
        payerId: rohan.id,
        amountPaise: 1_92_500,
        description: 'Dinner & Chai Run (with tip)',
        category: 'dining',
        date: d(-5),
        split: { mode: 'equal', participantIds: [aarav.id, rohan.id, meera.id] },
        reason: 'Updated total with tip',
      },
      'seed-replace-11',
    );
  }

  // Settlements
  await createSettlement(groupId, ananyaId, 'seed-settle-01', {
    fromUserId: ananya.id,
    toUserId: aarav.id,
    amountPaise: 15_00_000,
    date: d(-40),
    note: 'UPI rent share',
  });

  await createSettlement(groupId, rohanId, 'seed-settle-02', {
    fromUserId: rohan.id,
    toUserId: aarav.id,
    amountPaise: 14_00_000,
    date: d(-12),
    note: 'Bank transfer',
  });

  // Two recurring bills (monthly ACT Fibernet + weekly Maid/Housekeeping)
  await createRecurringBill(groupId, aaravId, {
    payerId: aarav.id,
    amountPaise: 1_41_482,
    description: 'ACT Fibernet Broadband',
    category: 'internet',
    split: { mode: 'equal', participantIds: allFour },
    cadence: 'monthly',
    dayOfMonth: 31,
    startDate: d(-62),
    isActive: true,
  });

  await createRecurringBill(groupId, meeraId, {
    payerId: meera.id,
    amountPaise: 1_20_000,
    description: 'Weekly Cleaning & Housekeeping',
    category: 'household',
    split: { mode: 'equal', participantIds: allFour },
    cadence: 'weekly',
    startDate: d(-21),
    isActive: true,
  });

  const materialized = await materializeGroupRecurringBills(groupId, aaravId, today);

  return {
    demoEmail: DEMO_USER_CREDENTIALS.email,
    groupId: createdGroup.id,
    inviteCode: createdGroup.inviteCode,
    expenseCount: expensesSeed.length + materialized.materializedCount,
  };
}

async function runCli(): Promise<void> {
  const env = loadEnv();
  await connectDatabase(env.MONGO_URI);
  try {
    const summary = await seedDatabase({ reset: true });
    logInfo('Seed completed', { ...summary });
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module) {
  runCli().catch((err: unknown) => {
    logError('Seed failed', { error: err instanceof Error ? err.message : String(err) });
    process.exit(1);
  });
}
