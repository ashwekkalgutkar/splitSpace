import { Schema, model, type Types } from 'mongoose';

export type IdempotencyResourceType =
  | 'expense'
  | 'expense_void'
  | 'expense_replace'
  | 'settlement'
  | 'settlement_void';

export interface IdempotencyRecordDocument {
  _id: Types.ObjectId;
  groupId: Types.ObjectId;
  key: string;
  requestHash: string;
  resourceType: IdempotencyResourceType;
  entryIds: Types.ObjectId[];
  createdAt: Date;
}

const idempotencyRecordSchema = new Schema<IdempotencyRecordDocument>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    key: { type: String, required: true, trim: true, maxlength: 128 },
    requestHash: { type: String, required: true },
    resourceType: {
      type: String,
      enum: ['expense', 'expense_void', 'expense_replace', 'settlement', 'settlement_void'],
      required: true,
    },
    entryIds: { type: [Schema.Types.ObjectId], required: true },
    createdAt: { type: Date, required: true, default: () => new Date(), immutable: true },
  },
  {
    versionKey: false,
  },
);

idempotencyRecordSchema.index({ groupId: 1, key: 1 }, { unique: true });

export const IdempotencyRecordModel = model<IdempotencyRecordDocument>(
  'IdempotencyRecord',
  idempotencyRecordSchema,
);
