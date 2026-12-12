export const CURRENCY_CODE = 'INR' as const;

export const TIMEZONE = 'Asia/Kolkata' as const;

export const MAX_AMOUNT_PAISE = 10_00_00_000;

export const BASIS_POINTS_TOTAL = 10_000;

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 50;

export const MAX_RECURRENCE_CATCHUP_PERIODS = 24;

export const GROUP_ROLES = ['owner', 'member'] as const;
export type GroupRole = (typeof GROUP_ROLES)[number];

export const SPLIT_MODES = ['equal', 'exact', 'percent', 'shares'] as const;
export type SplitMode = (typeof SPLIT_MODES)[number];

export const EXPENSE_CATEGORIES = [
  'rent',
  'groceries',
  'utilities',
  'internet',
  'household',
  'dining',
  'maintenance',
  'other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const LEDGER_ENTRY_TYPES = ['expense', 'settlement', 'reversal'] as const;
export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

export const RECURRENCE_CADENCES = ['monthly', 'weekly'] as const;
export type RecurrenceCadence = (typeof RECURRENCE_CADENCES)[number];

export const ACTIVITY_EVENT_TYPES = [
  'group_created',
  'member_joined',
  'expense_added',
  'expense_voided',
  'expense_replaced',
  'settlement_recorded',
  'settlement_voided',
  'recurring_created',
  'recurring_updated',
  'recurring_deleted',
  'recurring_materialized',
] as const;
export type ActivityEventType = (typeof ACTIVITY_EVENT_TYPES)[number];

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNPROCESSABLE_ENTITY: 'UNPROCESSABLE_ENTITY',
  SPLIT_RECONCILIATION_FAILED: 'SPLIT_RECONCILIATION_FAILED',
  INVALID_MEMBER: 'INVALID_MEMBER',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  EMAIL_ALREADY_EXISTS: 'EMAIL_ALREADY_EXISTS',
  ALREADY_MEMBER: 'ALREADY_MEMBER',
  ALREADY_REVERSED: 'ALREADY_REVERSED',
  IDEMPOTENCY_KEY_REQUIRED: 'IDEMPOTENCY_KEY_REQUIRED',
  IDEMPOTENCY_KEY_REUSED: 'IDEMPOTENCY_KEY_REUSED',
  INVALID_INVITE_CODE: 'INVALID_INVITE_CODE',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
