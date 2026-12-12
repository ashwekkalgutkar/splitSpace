import { createHash } from 'node:crypto';
import { ERROR_CODES, DomainError } from '@splitspace/shared';
import type { ClientSession, Types } from 'mongoose';

import { isDuplicateKeyError, withTransaction } from '../db/transaction';
import {
  IdempotencyRecordModel,
  type IdempotencyResourceType,
} from '../models/idempotencyRecord.model';

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const sorted: Record<string, unknown> = {};
    for (const [k, v] of entries) {
      sorted[k] = sortKeysDeep(v);
    }
    return sorted;
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeysDeep(value));
}

export function computeRequestHash(method: string, route: string, body: unknown): string {
  const payload = `${method.toUpperCase()}:${route}:${canonicalJson(body)}`;
  return createHash('sha256').update(payload).digest('hex');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export interface IdempotentResult<T> {
  readonly replayed: boolean;
  readonly data: T;
}

export async function runIdempotentMutation<T>(params: {
  readonly groupId: Types.ObjectId;
  readonly key: string;
  readonly requestHash: string;
  readonly resourceType: IdempotencyResourceType;
  readonly entryIds: readonly Types.ObjectId[];
  readonly execute: (session: ClientSession) => Promise<T>;
  readonly loadReplay: (entryIds: readonly Types.ObjectId[]) => Promise<T>;
}): Promise<IdempotentResult<T>> {
  try {
    const data = await withTransaction(async (session) => {
      await IdempotencyRecordModel.create(
        [
          {
            groupId: params.groupId,
            key: params.key,
            requestHash: params.requestHash,
            resourceType: params.resourceType,
            entryIds: [...params.entryIds],
          },
        ],
        { session },
      );
      return params.execute(session);
    });
    return { replayed: false, data };
  } catch (err) {
    if (!isDuplicateKeyError(err)) {
      throw err;
    }

    let existing = await IdempotencyRecordModel.findOne({
      groupId: params.groupId,
      key: params.key,
    }).lean();

    for (let retry = 0; existing === null && retry < 5; retry += 1) {
      await sleep(20 * (retry + 1));
      existing = await IdempotencyRecordModel.findOne({
        groupId: params.groupId,
        key: params.key,
      }).lean();
    }

    if (existing === null) {
      throw new DomainError(
        ERROR_CODES.CONFLICT,
        409,
        'Concurrent idempotency conflict; please retry with the same key',
      );
    }

    if (existing.requestHash !== params.requestHash) {
      throw new DomainError(
        ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
        409,
        'Idempotency-Key was already used for a different request payload',
      );
    }

    const replayData = await params.loadReplay(existing.entryIds);
    return { replayed: true, data: replayData };
  }
}
