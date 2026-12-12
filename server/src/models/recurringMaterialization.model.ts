import { Schema, model, type Types } from 'mongoose';

export interface RecurringMaterializationDocument {
  _id: Types.ObjectId;
  groupId: Types.ObjectId;
  billId: Types.ObjectId;
  period: string;
  entryId: Types.ObjectId;
  createdAt: Date;
}

const recurringMaterializationSchema = new Schema<RecurringMaterializationDocument>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    billId: { type: Schema.Types.ObjectId, ref: 'RecurringBill', required: true },
    period: { type: String, required: true },
    entryId: { type: Schema.Types.ObjectId, ref: 'LedgerEntry', required: true },
    createdAt: { type: Date, required: true, default: () => new Date(), immutable: true },
  },
  {
    versionKey: false,
  },
);

recurringMaterializationSchema.index({ billId: 1, period: 1 }, { unique: true });

export const RecurringMaterializationModel = model<RecurringMaterializationDocument>(
  'RecurringMaterialization',
  recurringMaterializationSchema,
);
