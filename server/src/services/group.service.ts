import { randomBytes } from 'node:crypto';
import {
  DomainError,
  ERROR_CODES,
  type CreateGroupInput,
  type GroupDetail,
  type GroupMember,
  type GroupSummary,
} from '@splitspace/shared';
import type { ClientSession, Types } from 'mongoose';

import { isDuplicateKeyError, withTransaction } from '../db/transaction';
import { ActivityModel } from '../models/activity.model';
import { GroupModel, type GroupDocument } from '../models/group.model';
import { UserModel } from '../models/user.model';
import { materializeGroupRecurringBills } from './recurring.service';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateInviteCode(length = 8): string {
  const bytes = randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i += 1) {
    const byte = bytes[i] ?? 0;
    const ch = INVITE_ALPHABET[byte % INVITE_ALPHABET.length] ?? 'A';
    code += ch;
  }
  return code;
}

export async function requireGroupMembership(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
  session?: ClientSession,
): Promise<GroupDocument> {
  const q = GroupModel.findOne({
    _id: groupId,
    'members.userId': userId,
  });
  if (session !== undefined) {
    q.session(session);
  }
  const group = await q.exec();
  if (group === null) {
    throw new DomainError(ERROR_CODES.NOT_FOUND, 404, 'House not found');
  }
  return group;
}

export function assertCanModifyEntry(
  group: GroupDocument,
  actorUserId: Types.ObjectId,
  entryCreatedBy: Types.ObjectId,
): void {
  const member = group.members.find((m) => m.userId.equals(actorUserId));
  if (member === undefined) {
    throw new DomainError(ERROR_CODES.NOT_FOUND, 404, 'House not found');
  }
  if (member.role === 'owner' || entryCreatedBy.equals(actorUserId)) {
    return;
  }
  throw new DomainError(
    ERROR_CODES.FORBIDDEN,
    403,
    'Only the house owner or entry creator may modify this entry',
  );
}

async function hydrateGroupMembers(group: GroupDocument): Promise<GroupMember[]> {
  const userIds = group.members.map((m) => m.userId);
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select({ name: 1, email: 1 })
    .lean()
    .exec();

  const userMap = new Map(users.map((u) => [u._id.toString(), u]));
  return group.members.map((member) => {
    const user = userMap.get(member.userId.toString());
    return {
      userId: member.userId.toString(),
      name: user?.name ?? 'Unknown Member',
      email: user?.email ?? 'unknown@splitspace.local',
      role: member.role,
      joinedAt: member.joinedAt.toISOString(),
    };
  });
}

async function toGroupDetail(group: GroupDocument): Promise<GroupDetail> {
  const members = await hydrateGroupMembers(group);
  return {
    id: group._id.toString(),
    name: group.name,
    inviteCode: group.inviteCode,
    createdBy: group.createdBy.toString(),
    members,
    createdAt: group.createdAt.toISOString(),
  };
}

export async function createGroup(
  userId: Types.ObjectId,
  input: CreateGroupInput,
): Promise<GroupDetail> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const inviteCode = generateInviteCode(8);
    try {
      const group = await withTransaction(async (session) => {
        const [created] = await GroupModel.create(
          [
            {
              name: input.name,
              inviteCode,
              createdBy: userId,
              members: [
                {
                  userId,
                  role: 'owner',
                  joinedAt: new Date(),
                },
              ],
            },
          ],
          { session },
        );
        if (created === undefined) {
          throw new Error('Failed to create group');
        }

        await ActivityModel.create(
          [
            {
              groupId: created._id,
              type: 'group_created',
              actorId: userId,
              metadata: { name: created.name },
            },
          ],
          { session },
        );

        return created;
      });
      return await toGroupDetail(group);
    } catch (err) {
      if (isDuplicateKeyError(err) && attempt < 4) {
        continue;
      }
      throw err;
    }
  }
  throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500, 'Could not allocate unique invite code');
}

export async function listUserGroups(userId: Types.ObjectId): Promise<GroupSummary[]> {
  const groups = await GroupModel.find({ 'members.userId': userId })
    .sort({ createdAt: -1, _id: -1 })
    .lean()
    .exec();

  return groups.map((group) => {
    const membership = group.members.find((m) => m.userId.equals(userId));
    return {
      id: group._id.toString(),
      name: group.name,
      inviteCode: group.inviteCode,
      role: membership?.role ?? 'member',
      memberCount: group.members.length,
      createdAt: group.createdAt.toISOString(),
    };
  });
}

export async function joinGroupByInviteCode(
  userId: Types.ObjectId,
  rawInviteCode: string,
): Promise<GroupDetail> {
  const normalizedCode = rawInviteCode.trim().toUpperCase();
  const group = await withTransaction(async (session) => {
    const existing = await GroupModel.findOne({ inviteCode: normalizedCode })
      .session(session)
      .exec();
    if (existing === null) {
      throw new DomainError(ERROR_CODES.INVALID_INVITE_CODE, 404, 'Invalid house invite code');
    }

    const alreadyMember = existing.members.some((m) => m.userId.equals(userId));
    if (alreadyMember) {
      throw new DomainError(ERROR_CODES.ALREADY_MEMBER, 409, 'Already a member of this house');
    }

    existing.members.push({
      userId,
      role: 'member',
      joinedAt: new Date(),
    });
    await existing.save({ session });

    await ActivityModel.create(
      [
        {
          groupId: existing._id,
          type: 'member_joined',
          actorId: userId,
        },
      ],
      { session },
    );

    return existing;
  });

  return toGroupDetail(group);
}

export async function getGroupDetail(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
): Promise<GroupDetail> {
  const group = await requireGroupMembership(groupId, userId);
  await materializeGroupRecurringBills(groupId, userId);
  return toGroupDetail(group);
}

export async function getGroupMembers(
  groupId: Types.ObjectId,
  userId: Types.ObjectId,
): Promise<GroupMember[]> {
  const group = await requireGroupMembership(groupId, userId);
  return hydrateGroupMembers(group);
}
