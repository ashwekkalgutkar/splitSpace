import {
  CURRENCY_CODE,
  EXPENSE_CATEGORIES,
  LEDGER_ENTRY_TYPES,
  type ExpenseCategory,
  type LedgerEntryType,
  type MaterializedShare,
  type SplitDefinition,
} from '@splitspace/shared';
import { Schema, model, type Types } from 'mongoose';

export interface LedgerEntryDocument {
  _id: Types.ObjectId;
  groupId: Types.ObjectId;
  type: LedgerEntryType;
  currency: typeof CURRENCY_CODE;
  date: string;
  payerId?: Types.ObjectId | undefined;
  amountPaise?: number | undefined;
  split?: SplitDefinition | undefined;
  shares?: MaterializedShare[] | undefined;
  description?: string | undefined;
  category?: ExpenseCategory | undefined;
  receiptNote?: string | undefined;
  recurringBillId?: Types.ObjectId | undefined;
  recurringPeriod?: string | undefined;
  fromUserId?: Types.ObjectId | undefined;
  toUserId?: Types.ObjectId | undefined;
  note?: string | undefined;
  reversesEntryId?: Types.ObjectId | undefined;
  reason?: string | undefined;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

const materializedShareSchema = new Schema<MaterializedShare>(
  {
    userId: { type: String, required: true },
    amountPaise: { type: Number, required: true },
  },
  { _id: false },
);

const ledgerEntrySchema = new Schema<LedgerEntryDocument>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    type: { type: String, enum: LEDGER_ENTRY_TYPES, required: true },
    currency: { type: String, enum: [CURRENCY_CODE], required: true, default: CURRENCY_CODE },
    date: { type: String, required: true },
    payerId: { type: Schema.Types.ObjectId, ref: 'User' },
    amountPaise: { type: Number },
    split: { type: Schema.Types.Mixed },
    shares: { type: [materializedShareSchema], default: undefined },
    description: { type: String, trim: true, maxlength: 200 },
    category: { type: String, enum: EXPENSE_CATEGORIES },
    receiptNote: { type: String, trim: true, maxlength: 500 },
    recurringBillId: { type: Schema.Types.ObjectId, ref: 'RecurringBill' },
    recurringPeriod: { type: String },
    fromUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    toUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, trim: true, maxlength: 200 },
    reversesEntryId: { type: Schema.Types.ObjectId, ref: 'LedgerEntry' },
    reason: { type: String, trim: true, maxlength: 200 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdAt: { type: Date, required: true, default: () => new Date(), immutable: true },
  },
  {
    versionKey: false,
  },
);

function rejectLedgerMutation(): never {
  throw new Error('Ledger entries are append-only and immutable');
}

ledgerEntrySchema.pre('save', function enforceAppendOnlySave() {
  if (!this.isNew) {
    throw new Error('Ledger entries cannot be modified after creation');
  }
});

const blockedOperations = [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'findOneAndReplace',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
] as const;

for (const op of blockedOperations) {
  ledgerEntrySchema.pre(op, rejectLedgerMutation);
}

ledgerEntrySchema.index({ groupId: 1, type: 1, date: -1, _id: -1 });
ledgerEntrySchema.index({ groupId: 1, type: 1, payerId: 1, date: -1, _id: -1 });
ledgerEntrySchema.index({ groupId: 1, type: 1, category: 1, date: -1, _id: -1 });
ledgerEntrySchema.index({ groupId: 1, createdAt: 1, _id: 1 });
ledgerEntrySchema.index(
  { groupId: 1, reversesEntryId: 1 },
  {
    unique: true,
    partialFilterExpression: { type: 'reversal' },
  },
);

export const LedgerEntryModel = model<LedgerEntryDocument>('LedgerEntry', ledgerEntrySchema);
