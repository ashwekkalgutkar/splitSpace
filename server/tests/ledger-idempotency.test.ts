import { ERROR_CODES } from '@splitspace/shared';
import type { Express } from 'express';
import request from 'supertest';

import { createApp } from '../src/app';
import type { AppEnv } from '../src/config/env';
import { ActivityModel } from '../src/models/activity.model';
import { LedgerEntryModel } from '../src/models/ledgerEntry.model';
import { clearTestDb, setupTestDb, teardownTestDb } from './helpers/testDb';

describe('ledger immutability, idempotency, concurrency, and reversals', () => {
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

  async function setupHouse() {
    const a = request.agent(app);
    const b = request.agent(app);

    const resA = await a
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'alice@example.com', password: 'password123' })
      .expect(201);
    const resB = await b
      .post('/api/auth/register')
      .send({ name: 'Bob', email: 'bob@example.com', password: 'password123' })
      .expect(201);

    const aliceId = (resA.body as { data: { user: { id: string } } }).data.user.id;
    const bobId = (resB.body as { data: { user: { id: string } } }).data.user.id;

    const grp = await a.post('/api/groups').send({ name: 'Flat 1' }).expect(201);
    const { id: groupId, inviteCode } = (
      grp.body as { data: { id: string; inviteCode: string } }
    ).data;
    await b.post('/api/groups/join').send({ inviteCode }).expect(200);

    return { a, b, aliceId, bobId, groupId };
  }

  test('blocks direct Mongoose updates and deletes on LedgerEntryModel', async () => {
    const { a, aliceId, bobId, groupId } = await setupHouse();
    const res = await a
      .post(`/api/groups/${groupId}/expenses`)
      .set('Idempotency-Key', 'immut-1')
      .send({
        payerId: aliceId,
        amountPaise: 5000,
        description: 'Tea',
        category: 'groceries',
        date: '2026-03-05',
        split: { mode: 'equal', participantIds: [aliceId, bobId] },
      })
      .expect(201);
    const entryId = (res.body as { data: { id: string } }).data.id;

    await expect(
      LedgerEntryModel.updateOne({ _id: entryId }, { $set: { amountPaise: 9999 } }).exec(),
    ).rejects.toThrow(/append-only/i);
    await expect(LedgerEntryModel.deleteOne({ _id: entryId }).exec()).rejects.toThrow(
      /append-only/i,
    );
  });

  test('requires Idempotency-Key, replays matching requests, and rejects payload mismatch with 409', async () => {
    const { a, aliceId, bobId, groupId } = await setupHouse();

    const payload = {
      payerId: aliceId,
      amountPaise: 10_000,
      description: 'Groceries',
      category: 'groceries',
      date: '2026-03-06',
      split: { mode: 'equal', participantIds: [aliceId, bobId] },
    };

    const missingKey = await a.post(`/api/groups/${groupId}/expenses`).send(payload);
    expect(missingKey.status).toBe(400);
    expect((missingKey.body as { error: { code: string } }).error.code).toBe(
      ERROR_CODES.IDEMPOTENCY_KEY_REQUIRED,
    );

    const first = await a
      .post(`/api/groups/${groupId}/expenses`)
      .set('Idempotency-Key', 'idem-key-1')
      .send(payload);
    expect(first.status).toBe(201);

    const replay = await a
      .post(`/api/groups/${groupId}/expenses`)
      .set('Idempotency-Key', 'idem-key-1')
      .send(payload);
    expect(replay.status).toBe(200);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect((replay.body as { data: { id: string } }).data.id).toBe(
      (first.body as { data: { id: string } }).data.id,
    );

    const reused = await a
      .post(`/api/groups/${groupId}/expenses`)
      .set('Idempotency-Key', 'idem-key-1')
      .send({ ...payload, amountPaise: 12_000 });
    expect(reused.status).toBe(409);
    expect((reused.body as { error: { code: string } }).error.code).toBe(
      ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
    );

    expect(await LedgerEntryModel.countDocuments({ groupId, type: 'expense' })).toBe(1);
    expect(await ActivityModel.countDocuments({ groupId, type: 'expense_added' })).toBe(1);
  });

  test('parallel identical idempotent requests create exactly one ledger entry and one activity', async () => {
    const { a, aliceId, bobId, groupId } = await setupHouse();
    const payload = {
      payerId: aliceId,
      amountPaise: 7500,
      description: 'Parallel Dinner',
      category: 'dining',
      date: '2026-03-07',
      split: { mode: 'equal', participantIds: [aliceId, bobId] },
    };

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        a
          .post(`/api/groups/${groupId}/expenses`)
          .set('Idempotency-Key', 'parallel-same-key')
          .send(payload),
      ),
    );

    const ids = new Set<string>();
    for (const res of responses) {
      expect([200, 201]).toContain(res.status);
      ids.add((res.body as { data: { id: string } }).data.id);
    }

    expect(ids.size).toBe(1);
    expect(await LedgerEntryModel.countDocuments({ groupId, type: 'expense' })).toBe(1);
    expect(await ActivityModel.countDocuments({ groupId, type: 'expense_added' })).toBe(1);
  });

  test('void restores balances, rejects double reversal, and replace commits atomically', async () => {
    const { a, aliceId, bobId, groupId } = await setupHouse();

    const expRes = await a
      .post(`/api/groups/${groupId}/expenses`)
      .set('Idempotency-Key', 'exp-void-test')
      .send({
        payerId: aliceId,
        amountPaise: 4000,
        description: 'Internet',
        category: 'internet',
        date: '2026-03-08',
        split: { mode: 'equal', participantIds: [aliceId, bobId] },
      })
      .expect(201);
    const expId = (expRes.body as { data: { id: string } }).data.id;

    const balBeforeVoid = await a.get(`/api/groups/${groupId}/balances`).expect(200);
    expect(
      (balBeforeVoid.body as { data: { balances: Array<{ userId: string; netPaise: number }> } }).data
        .balances,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: aliceId, netPaise: 2000 }),
        expect.objectContaining({ userId: bobId, netPaise: -2000 }),
      ]),
    );

    await a.post(`/api/expenses/${expId}/void`).send({ reason: 'Wrong amount' }).expect(201);

    const doubleVoid = await a.post(`/api/expenses/${expId}/void`).send({});
    expect(doubleVoid.status).toBe(409);
    expect((doubleVoid.body as { error: { code: string } }).error.code).toBe(
      ERROR_CODES.ALREADY_REVERSED,
    );

    const balAfterVoid = await a.get(`/api/groups/${groupId}/balances`).expect(200);
    for (const row of (
      balAfterVoid.body as { data: { balances: Array<{ netPaise: number }> } }
    ).data.balances) {
      expect(row.netPaise).toBe(0);
    }

    const exp2 = await a
      .post(`/api/groups/${groupId}/expenses`)
      .set('Idempotency-Key', 'exp-replace-src')
      .send({
        payerId: aliceId,
        amountPaise: 1000,
        description: 'Coffee',
        category: 'dining',
        date: '2026-03-09',
        split: { mode: 'equal', participantIds: [aliceId, bobId] },
      })
      .expect(201);
    const exp2Id = (exp2.body as { data: { id: string } }).data.id;

    await a
      .post(`/api/expenses/${exp2Id}/replace`)
      .send({
        payerId: aliceId,
        amountPaise: 1600,
        description: 'Coffee + Pastry',
        category: 'dining',
        date: '2026-03-09',
        split: { mode: 'equal', participantIds: [aliceId, bobId] },
      })
      .expect(201);

    const balAfterReplace = await a.get(`/api/groups/${groupId}/balances`).expect(200);
    expect(
      (balAfterReplace.body as { data: { balances: Array<{ userId: string; netPaise: number }> } })
        .data.balances,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: aliceId, netPaise: 800 }),
        expect.objectContaining({ userId: bobId, netPaise: -800 }),
      ]),
    );
  });

  test('rejects non-member split participants with 422', async () => {
    const { a, aliceId, groupId } = await setupHouse();
    const res = await a
      .post(`/api/groups/${groupId}/expenses`)
      .set('Idempotency-Key', 'bad-member-split')
      .send({
        payerId: aliceId,
        amountPaise: 1000,
        description: 'Test',
        category: 'other',
        date: '2026-03-09',
        split: { mode: 'equal', participantIds: [aliceId, '507f1f77bcf86cd799439011'] },
      });
    expect(res.status).toBe(422);
    expect((res.body as { error: { code: string } }).error.code).toBe(ERROR_CODES.INVALID_MEMBER);
  });
});
