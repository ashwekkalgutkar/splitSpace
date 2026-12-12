import { GROUP_ROLES, type GroupRole } from '@splitspace/shared';
import { Schema, model, type Types } from 'mongoose';

export interface GroupMemberSubdoc {
  userId: Types.ObjectId;
  role: GroupRole;
  joinedAt: Date;
}

export interface GroupDocument {
  _id: Types.ObjectId;
  name: string;
  inviteCode: string;
  createdBy: Types.ObjectId;
  members: GroupMemberSubdoc[];
  createdAt: Date;
  updatedAt: Date;
}

const groupMemberSchema = new Schema<GroupMemberSubdoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: GROUP_ROLES, required: true },
    joinedAt: { type: Date, required: true, default: () => new Date() },
  },
  { _id: false },
);

const groupSchema = new Schema<GroupDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    inviteCode: { type: String, required: true, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    members: { type: [groupMemberSchema], required: true, default: [] },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

groupSchema.index({ inviteCode: 1 }, { unique: true });
groupSchema.index({ 'members.userId': 1 });

export const GroupModel = model<GroupDocument>('Group', groupSchema);
