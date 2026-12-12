import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

import type { AppEnv } from '../../src/config/env';
import { ActivityModel } from '../../src/models/activity.model';
import { GroupModel } from '../../src/models/group.model';
import { IdempotencyRecordModel } from '../../src/models/idempotencyRecord.model';
import { LedgerEntryModel } from '../../src/models/ledgerEntry.model';
import { RecurringBillModel } from '../../src/models/recurringBill.model';
import { RecurringMaterializationModel } from '../../src/models/recurringMaterialization.model';
import { UserModel } from '../../src/models/user.model';

let replSet: MongoMemoryReplSet | undefined;

export async function setupTestDb(): Promise<AppEnv> {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const mongoUri = replSet.getUri('splitspace_test');
  mongoose.set('strictQuery', true);
  await mongoose.connect(mongoUri);

  await Promise.all([
    UserModel.syncIndexes(),
    GroupModel.syncIndexes(),
    LedgerEntryModel.syncIndexes(),
    ActivityModel.syncIndexes(),
    RecurringBillModel.syncIndexes(),
    RecurringMaterializationModel.syncIndexes(),
    IdempotencyRecordModel.syncIndexes(),
  ]);

  return {
    NODE_ENV: 'test',
    PORT: 4001,
    MONGO_URI: mongoUri,
    JWT_SECRET: 'test-jwt-secret-that-is-longer-than-32-characters',
    CLIENT_ORIGIN: 'http://localhost:5173',
  };
}

export async function clearTestDb(): Promise<void> {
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

export async function teardownTestDb(): Promise<void> {
  await mongoose.disconnect();
  if (replSet !== undefined) {
    await replSet.stop();
    replSet = undefined;
  }
}
