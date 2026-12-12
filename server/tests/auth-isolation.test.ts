import { ERROR_CODES } from '@splitspace/shared';
import type { Express } from 'express';
import request from 'supertest';

import { createApp } from '../src/app';
import type { AppEnv } from '../src/config/env';
import { clearTestDb, setupTestDb, teardownTestDb } from './helpers/testDb';

describe('auth and non-member authorization isolation', () => {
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

  async function registerAndAgent(name: string, email: string) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({
      name,
      email,
      password: 'password123',
    });
    expect(res.status).toBe(201);
    return {
      agent,
      userId: (res.body as { data: { user: { id: string } } }).data.user.id,
    };
  }

  test('register, me, logout, login, duplicate email 409, and invalid credentials 401', async () => {
    const { agent } = await registerAndAgent('Aarav', 'aarav@example.com');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect((meRes.body as { data: { user: { email: string } } }).data.user.email).toBe(
      'aarav@example.com',
    );

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Other',
      email: 'aarav@example.com',
      password: 'password123',
    });
    expect(dupRes.status).toBe(409);
    expect((dupRes.body as { error: { code: string } }).error.code).toBe(
      ERROR_CODES.EMAIL_ALREADY_EXISTS,
    );

    await agent.post('/api/auth/logout').expect(200);
    await agent.get('/api/auth/me').expect(401);

    await agent
      .post('/api/auth/login')
      .send({ email: 'aarav@example.com', password: 'wrong-password' })
      .expect(401);

    await agent
      .post('/api/auth/login')
      .send({ email: 'aarav@example.com', password: 'password123' })
      .expect(200);
  });

  test('rate-limits auth endpoints when threshold is exceeded', async () => {
    const limitedApp = createApp(env, { authRateLimitMax: 2 });
    await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: 'x@example.com', password: 'pw' })
      .expect(401);
    await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: 'x@example.com', password: 'pw' })
      .expect(401);

    const blocked = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: 'x@example.com', password: 'pw' });
    expect(blocked.status).toBe(429);
    expect((blocked.body as { error: { code: string } }).error.code).toBe(
      ERROR_CODES.RATE_LIMITED,
    );
  });

  test('non-member receives 404 across all house-scoped read and write routes', async () => {
    const owner = await registerAndAgent('Owner', 'owner@example.com');
    const member = await registerAndAgent('Member', 'member@example.com');
    const outsider = await registerAndAgent('Outsider', 'outsider@example.com');

    const groupRes = await owner.agent.post('/api/groups').send({ name: 'House A' }).expect(201);
    const group = (groupRes.body as { data: { id: string; inviteCode: string } }).data;

    await member.agent.post('/api/groups/join').send({ inviteCode: group.inviteCode }).expect(200);

    const expRes = await member.agent
      .post(`/api/groups/${group.id}/expenses`)
      .set('Idempotency-Key', 'k-exp-1')
      .send({
        payerId: member.userId,
        amountPaise: 2000,
        description: 'Milk',
        category: 'groceries',
        date: '2026-03-01',
        split: { mode: 'equal', participantIds: [owner.userId, member.userId] },
      })
      .expect(201);
    const expenseId = (expRes.body as { data: { id: string } }).data.id;

    const setRes = await member.agent
      .post(`/api/groups/${group.id}/settlements`)
      .set('Idempotency-Key', 'k-set-1')
      .send({
        fromUserId: owner.userId,
        toUserId: member.userId,
        amountPaise: 1000,
        date: '2026-03-02',
      })
      .expect(201);
    const settlementId = (setRes.body as { data: { id: string } }).data.id;

    const checks = [
      outsider.agent.get(`/api/groups/${group.id}`),
      outsider.agent.get(`/api/groups/${group.id}/members`),
      outsider.agent.get(`/api/groups/${group.id}/expenses`),
      outsider.agent
        .post(`/api/groups/${group.id}/expenses`)
        .set('Idempotency-Key', 'out-k1')
        .send({
          payerId: outsider.userId,
          amountPaise: 100,
          description: 'Sneak',
          category: 'other',
          date: '2026-03-01',
          split: { mode: 'equal', participantIds: [outsider.userId] },
        }),
      outsider.agent.post(`/api/expenses/${expenseId}/void`).send({}),
      outsider.agent.post(`/api/groups/${group.id}/settlements`).set('Idempotency-Key', 'out-k2').send({
        fromUserId: owner.userId,
        toUserId: member.userId,
        amountPaise: 500,
        date: '2026-03-01',
      }),
      outsider.agent.post(`/api/settlements/${settlementId}/void`).send({}),
      outsider.agent.get(`/api/groups/${group.id}/balances`),
      outsider.agent.get(`/api/groups/${group.id}/recurring`),
      outsider.agent.post(`/api/groups/${group.id}/recurring/materialize`),
      outsider.agent.get(`/api/groups/${group.id}/statement?month=2026-03`),
      outsider.agent.get(`/api/groups/${group.id}/activity`),
    ];

    const responses = await Promise.all(checks);
    for (const res of responses) {
      expect(res.status).toBe(404);
      expect((res.body as { error: { code: string } }).error.code).toBe(ERROR_CODES.NOT_FOUND);
    }
  });

  test('only entry creator or group owner can void an entry', async () => {
    const owner = await registerAndAgent('Owner', 'owner2@example.com');
    const memberA = await registerAndAgent('Member A', 'mema@example.com');
    const memberB = await registerAndAgent('Member B', 'memb@example.com');

    const groupRes = await owner.agent.post('/api/groups').send({ name: 'House B' }).expect(201);
    const group = (groupRes.body as { data: { id: string; inviteCode: string } }).data;
    await memberA.agent.post('/api/groups/join').send({ inviteCode: group.inviteCode }).expect(200);
    await memberB.agent.post('/api/groups/join').send({ inviteCode: group.inviteCode }).expect(200);

    const expRes = await memberA.agent
      .post(`/api/groups/${group.id}/expenses`)
      .set('Idempotency-Key', 'k-owner-check')
      .send({
        payerId: memberA.userId,
        amountPaise: 3000,
        description: 'Bread',
        category: 'groceries',
        date: '2026-03-03',
        split: { mode: 'equal', participantIds: [owner.userId, memberA.userId, memberB.userId] },
      })
      .expect(201);
    const expId = (expRes.body as { data: { id: string } }).data.id;

    const forbidden = await memberB.agent.post(`/api/expenses/${expId}/void`).send({});
    expect(forbidden.status).toBe(403);

    await owner.agent.post(`/api/expenses/${expId}/void`).send({ reason: 'Owner override' }).expect(201);
  });
});
