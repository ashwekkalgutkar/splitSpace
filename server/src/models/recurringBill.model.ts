import {
  EXPENSE_CATEGORIES,
  RECURRENCE_CADENCES,
  type ExpenseCategory,
  type RecurrenceCadence,
  type SplitDefinition,
} from '@splitspace/shared';
import { Schema, model, type Types } from 'mongoose';

export interface RecurringBillDocument {
  _id: Types.ObjectId;
  groupId: Types.ObjectId;
  payerId: Types.ObjectId;
  amountPaise: number;
  description: string;
  category: ExpenseCategory;
  split: SplitDefinition;
  cadence: RecurrenceCadence;
  dayOfMonth?: number | undefined;
  startDate: string;
  isActive: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const recurringBillSchema = new Schema<RecurringBillDocument>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    payerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amountPaise: { type: Number, required: true },
    description: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    split: { type: Schema.Types.Mixed, required: true },
    cadence: { type: String, enum: RECURRENCE_CADENCES, required: true },
    dayOfMonth: { type: Number },
    startDate: { type: String, required: true },
    isActive: { type: Boolean, required: true, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

recurringBillSchema.index({ groupId: 1, isActive: 1, startDate: 1 });

export const RecurringBillModel = model<RecurringBillDocument>(
  'RecurringBill',
  recurringBillSchema,
);
