import { calendarDateSchema, createValidationError } from '@splitspace/shared';
import { Types } from 'mongoose';
import { z } from 'zod';

const expenseCursorPayloadSchema = z
  .object({
    date: calendarDateSchema,
    id: z.string().refine((val) => Types.ObjectId.isValid(val), 'Invalid cursor id'),
  })
  .strict();

export function encodeExpenseCursor(date: string, id: string): string {
  return Buffer.from(JSON.stringify({ date, id }), 'utf8').toString('base64url');
}

export function decodeExpenseCursor(cursor: string): { date: string; id: Types.ObjectId } {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = expenseCursorPayloadSchema.parse(JSON.parse(raw));
    return { date: parsed.date, id: new Types.ObjectId(parsed.id) };
  } catch {
    throw createValidationError('Invalid pagination cursor');
  }
}

export function encodeObjectIdCursor(id: string): string {
  return Buffer.from(JSON.stringify({ id }), 'utf8').toString('base64url');
}

const idCursorSchema = z
  .object({
    id: z.string().refine((val) => Types.ObjectId.isValid(val), 'Invalid cursor id'),
  })
  .strict();

export function decodeObjectIdCursor(cursor: string): Types.ObjectId {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = idCursorSchema.parse(JSON.parse(raw));
    return new Types.ObjectId(parsed.id);
  } catch {
    throw createValidationError('Invalid pagination cursor');
  }
}
