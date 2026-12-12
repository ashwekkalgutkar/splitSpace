import { ACTIVITY_EVENT_TYPES, type ActivityEventType } from '@splitspace/shared';
import { Schema, model, type Types } from 'mongoose';

export interface ActivityDocument {
  _id: Types.ObjectId;
  groupId: Types.ObjectId;
  type: ActivityEventType;
  actorId: Types.ObjectId;
  entryId?: Types.ObjectId | undefined;
  metadata?: Record<string, unknown> | undefined;
  createdAt: Date;
}

const activitySchema = new Schema<ActivityDocument>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    type: { type: String, enum: ACTIVITY_EVENT_TYPES, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    entryId: { type: Schema.Types.ObjectId, ref: 'LedgerEntry' },
    metadata: { type: Schema.Types.Mixed },
    createdAt: { type: Date, required: true, default: () => new Date(), immutable: true },
  },
  {
    versionKey: false,
  },
);

activitySchema.index({ groupId: 1, _id: -1 });

export const ActivityModel = model<ActivityDocument>('Activity', activitySchema);
