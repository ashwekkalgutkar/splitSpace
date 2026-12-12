import type { MonthlyStatement } from '@splitspace/shared';
import type { Express } from 'express';
import { Types } from 'mongoose';
import request from 'supertest';

import { createApp } from '../src/app';
import type { AppEnv } from '../src/config/env';
import { LedgerEntryModel } from '../src/models/ledgerEntry.model';
import { DEMO_USER_CREDENTIALS, seedDatabase } from '../src/scripts/seed';
import { materializeGroupRecurringBills } from '../src/services/recurring.service';
import { clearTestDb, setupTestDb, teardownTestDb } from './helpers/testDb';

describe('recurring materialization, monthly statements, and seed', () => {
  let env: AppEnv;
  let app: Express;

  beforeAll(async () => {
    env = await setupTestDb();
    app = createApp(env);
  }, 60_000);

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  test('materializes month-end clamped periods safely under concurrent calls without duplicates', async () => {
    const a = request.agent(app);
    const reg = await a
      .post('/api/auth/register')
      .send({ name: 'Aarav', email: 'aarav@flat.in', password: 'password123' })
      .expect(201);
    const userId = (reg.body as { data: { user: { id: string } } }).data.user.id;

    const grp = await a.post('/api/groups').send({ name: 'Flat' }).expect(201);
    const groupId = (grp.body as { data: { id: string } }).data.id;

    await a
      .post(`/api/groups/${groupId}/recurring`)
      .send({
        payerId: userId,
        amountPaise: 50_000,
        description: 'Monthly Rent',
        category: 'rent',
        split: { mode: 'equal', participantIds: [userId] },
        cadence: 'monthly',
        dayOfMonth: 31,
        startDate: '2024-01-31',
        isActive: true,
      })
      .expect(201);

    const groupObjId = new Types.ObjectId(groupId);
    const actorObjId = new Types.ObjectId(userId);

    // Concurrent calls racing on the same periods
    await Promise.all([
      materializeGroupRecurringBills(groupObjId, actorObjId, '2024-04-30'),
      materializeGroupRecurringBills(groupObjId, actorObjId, '2024-04-30'),
      materializeGroupRecurringBills(groupObjId, actorObjId, '2024-04-30'),
    ]);

    const entries = await LedgerEntryModel.find({ groupId: groupObjId, type: 'expense' })
      .sort({ date: 1 })
      .lean()
      .exec();

    expect(entries.map((e) => e.date)).toEqual([
      '2024-01-31',
      '2024-02-29',
      '2024-03-31',
      '2024-04-30',
    ]);
  });

  test('monthly statement enforces strict month boundaries and excludes voided entries', async () => {
    const a = request.agent(app);
    const b = request.agent(app);

    const regA = await a
      .post('/api/auth/register')
      .send({ name: 'A', email: 'a@flat.in', password: 'password123' })
      .expect(201);
    const regB = await b
      .post('/api/auth/register')
      .send({ name: 'B', email: 'b@flat.in', password: 'password123' })
      .expect(201);

    const userA = (regA.body as { data: { user: { id: string } } }).data.user.id;
    const userB = (regB.body as { data: { user: { id: string } } }).data.user.id;

    const grp = await a.post('/api/groups').send({ name: 'Statement Flat' }).expect(201);
    const { id: groupId, inviteCode } = (
      grp.body as { data: { id: string; inviteCode: string } }
    ).data;
    await b.post('/api/groups/join').send({ inviteCode }).expect(200);

    // Adjacent month boundaries (Feb 29 and Apr 01) should NOT appear in 2024-03
    await a
      .post(`/api/groups/${groupId}/expenses`)
      .set('Idempotency-Key', 'st-feb')
      .send({
        payerId: userA,
        amountPaise: 1000,
        description: 'Feb leap day',
        category: 'groceries',
        date: '2024-02-29',
        split: { mode: 'equal', participantIds: [userA, userB] },
      })
      .expect(201);

    await a
      .post(`/api/groups/${groupId}/expenses`)
      .set('Idempotency-Key', 'st-mar-1')
      .send({
        payerId: userA,
        amountPaise: 4000,
        description: 'Mar groceries',
        category: 'groceries',
        date: '2024-03-15',
        split: { mode: 'equal', participantIds: [userA, userB] },
      })
      .expect(201);

    const voidTarget = await a
      .post(`/api/groups/${groupId}/expenses`)
      .set('Idempotency-Key', 'st-mar-void')
      .send({
        payerId: userB,
        amountPaise: 9000,
        description: 'Mistake',
        category: 'dining',
        date: '2024-03-20',
        split: { mode: 'equal', participantIds: [userA, userB] },
      })
      .expect(201);
    const voidTargetId = (voidTarget.body as { data: { id: string } }).data.id;
    await a.post(`/api/expenses/${voidTargetId}/void`).send({}).expect(201);

    await a
      .post(`/api/groups/${groupId}/expenses`)
      .set('Idempotency-Key', 'st-apr')
      .send({
        payerId: userA,
        amountPaise: 2000,
        description: 'Apr first',
        category: 'utilities',
        date: '2024-04-01',
        split: { mode: 'equal', participantIds: [userA, userB] },
      })
      .expect(201);

    const res = await a.get(`/api/groups/${groupId}/statement?month=2024-03`).expect(200);
    const statement = (res.body as { data: MonthlyStatement }).data;

    expect(statement.month).toBe('2024-03');
    expect(statement.entryCount).toBe(1);
    expect(statement.byCategory).toEqual([{ category: 'groceries', totalPaise: 4000, count: 1 }]);
    expect(statement.byDay).toEqual([{ date: '2024-03-15', totalPaise: 4000, count: 1 }]);
    expect(statement.byMember).toEqual(
      expect.arrayContaining([
        { userId: userA, paidPaise: 4000, owedPaise: 2000, netPaise: 2000 },
        { userId: userB, paidPaise: 0, owedPaise: 2000, netPaise: -2000 },
      ]),
    );
  });

  test('seedDatabase creates believable 4-person flat and balances simplify cleanly', async () => {
    const summary = await seedDatabase({ reset: true });
    expect(summary.demoEmail).toBe(DEMO_USER_CREDENTIALS.email);

    const agent = request.agent(app);
    await agent
      .post('/api/auth/login')
      .send({
        email: DEMO_USER_CREDENTIALS.email,
        password: DEMO_USER_CREDENTIALS.password,
      })
      .expect(200);

    const balRes = await agent.get(`/api/groups/${summary.groupId}/balances`).expect(200);
    const body = balRes.body as {
      data: {
        balances: Array<{ userId: string; netPaise: number }>;
        simplifiedTransfers: Array<{ fromUserId: string; toUserId: string; amountPaise: number }>;
      };
    };

    expect(body.data.balances).toHaveLength(4);
    const netMap = new Map(body.data.balances.map((b) => [b.userId, b.netPaise]));
    for (const t of body.data.simplifiedTransfers) {
      netMap.set(t.fromUserId, (netMap.get(t.fromUserId) ?? 0) + t.amountPaise);
      netMap.set(t.toUserId, (netMap.get(t.toUserId) ?? 0) - t.amountPaise);
    }
    for (const finalNet of netMap.values()) {
      expect(finalNet).toBe(0);
    }
  });
});
