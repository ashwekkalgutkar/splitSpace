import type {
  ActivityItem,
  ExpenseLedgerEntry,
  LedgerEntry,
  RecurringBill,
  ReversalLedgerEntry,
  SettlementLedgerEntry,
  UserPublic,
} from '@splitspace/shared';
import type { Document, Types } from 'mongoose';

import type { ActivityDocument } from '../models/activity.model';
import type { LedgerEntryDocument } from '../models/ledgerEntry.model';
import type { RecurringBillDocument } from '../models/recurringBill.model';
import type { UserDocument } from '../models/user.model';

type Lean<T> = Omit<T, keyof Document> & { _id: Types.ObjectId };

export function toUserPublic(doc: UserDocument | Lean<UserDocument>): UserPublic {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function toExpenseLedgerEntry(
  doc: LedgerEntryDocument | Lean<LedgerEntryDocument>,
): ExpenseLedgerEntry {
  if (
    doc.type !== 'expense' ||
    doc.payerId === undefined ||
    doc.amountPaise === undefined ||
    doc.split === undefined ||
    doc.shares === undefined ||
    doc.description === undefined ||
    doc.category === undefined
  ) {
    throw new Error(`Invalid expense ledger document ${doc._id.toString()}`);
  }

  const entry: ExpenseLedgerEntry = {
    id: doc._id.toString(),
    type: 'expense',
    groupId: doc.groupId.toString(),
    currency: doc.currency,
    date: doc.date,
    payerId: doc.payerId.toString(),
    amountPaise: doc.amountPaise,
    split: doc.split,
    shares: doc.shares.map((s) => ({ userId: s.userId, amountPaise: s.amountPaise })),
    description: doc.description,
    category: doc.category,
    createdBy: doc.createdBy.toString(),
    createdAt: doc.createdAt.toISOString(),
  };

  if (doc.receiptNote !== undefined) {
    entry.receiptNote = doc.receiptNote;
  }
  if (doc.recurringBillId !== undefined) {
    entry.recurringBillId = doc.recurringBillId.toString();
  }
  if (doc.recurringPeriod !== undefined) {
    entry.recurringPeriod = doc.recurringPeriod;
  }

  return entry;
}

export function toSettlementLedgerEntry(
  doc: LedgerEntryDocument | Lean<LedgerEntryDocument>,
): SettlementLedgerEntry {
  if (
    doc.type !== 'settlement' ||
    doc.fromUserId === undefined ||
    doc.toUserId === undefined ||
    doc.amountPaise === undefined
  ) {
    throw new Error(`Invalid settlement ledger document ${doc._id.toString()}`);
  }

  const entry: SettlementLedgerEntry = {
    id: doc._id.toString(),
    type: 'settlement',
    groupId: doc.groupId.toString(),
    currency: doc.currency,
    date: doc.date,
    fromUserId: doc.fromUserId.toString(),
    toUserId: doc.toUserId.toString(),
    amountPaise: doc.amountPaise,
    createdBy: doc.createdBy.toString(),
    createdAt: doc.createdAt.toISOString(),
  };

  if (doc.note !== undefined) {
    entry.note = doc.note;
  }

  return entry;
}

export function toReversalLedgerEntry(
  doc: LedgerEntryDocument | Lean<LedgerEntryDocument>,
): ReversalLedgerEntry {
  if (doc.type !== 'reversal' || doc.reversesEntryId === undefined) {
    throw new Error(`Invalid reversal ledger document ${doc._id.toString()}`);
  }

  const entry: ReversalLedgerEntry = {
    id: doc._id.toString(),
    type: 'reversal',
    groupId: doc.groupId.toString(),
    date: doc.date,
    reversesEntryId: doc.reversesEntryId.toString(),
    createdBy: doc.createdBy.toString(),
    createdAt: doc.createdAt.toISOString(),
  };

  if (doc.reason !== undefined) {
    entry.reason = doc.reason;
  }

  return entry;
}

export function toLedgerEntry(
  doc: LedgerEntryDocument | Lean<LedgerEntryDocument>,
): LedgerEntry {
  switch (doc.type) {
    case 'expense':
      return toExpenseLedgerEntry(doc);
    case 'settlement':
      return toSettlementLedgerEntry(doc);
    case 'reversal':
      return toReversalLedgerEntry(doc);
  }
}

export function toRecurringBill(
  doc: RecurringBillDocument | Lean<RecurringBillDocument>,
): RecurringBill {
  const bill: RecurringBill = {
    id: doc._id.toString(),
    groupId: doc.groupId.toString(),
    payerId: doc.payerId.toString(),
    amountPaise: doc.amountPaise,
    description: doc.description,
    category: doc.category,
    split: doc.split,
    cadence: doc.cadence,
    startDate: doc.startDate,
    isActive: doc.isActive,
    createdBy: doc.createdBy.toString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
  if (doc.dayOfMonth !== undefined) {
    bill.dayOfMonth = doc.dayOfMonth;
  }
  return bill;
}

export function toActivityItem(
  doc: ActivityDocument | Lean<ActivityDocument>,
): ActivityItem {
  const item: ActivityItem = {
    id: doc._id.toString(),
    groupId: doc.groupId.toString(),
    type: doc.type,
    actorId: doc.actorId.toString(),
    createdAt: doc.createdAt.toISOString(),
  };
  if (doc.entryId !== undefined) {
    item.entryId = doc.entryId.toString();
  }
  if (doc.metadata !== undefined) {
    item.metadata = doc.metadata;
  }
  return item;
}
