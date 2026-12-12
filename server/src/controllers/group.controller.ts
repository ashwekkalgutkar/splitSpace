import type { CreateGroupInput, JoinGroupInput } from '@splitspace/shared';
import type { Request, Response } from 'express';

import { getAuthUserId } from '../middleware/auth';
import { parseObjectIdParam } from '../middleware/validate';
import {
  createGroup,
  getGroupDetail,
  getGroupMembers,
  joinGroupByInviteCode,
  listUserGroups,
} from '../services/group.service';

export const groupController = {
  async create(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const group = await createGroup(userId, req.body as CreateGroupInput);
    res.status(201).json({ data: group });
  },

  async list(_req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groups = await listUserGroups(userId);
    res.status(200).json({ data: groups });
  },

  async getById(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const group = await getGroupDetail(groupId, userId);
    res.status(200).json({ data: group });
  },

  async join(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const body = req.body as JoinGroupInput;
    const group = await joinGroupByInviteCode(userId, body.inviteCode);
    res.status(200).json({ data: group });
  },

  async members(req: Request, res: Response): Promise<void> {
    const userId = getAuthUserId(res);
    const groupId = parseObjectIdParam(req.params.id, 'groupId');
    const members = await getGroupMembers(groupId, userId);
    res.status(200).json({ data: members });
  },
};
