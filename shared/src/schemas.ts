import {
  ACTIVITY_EVENT_TYPES,
  BASIS_POINTS_TOTAL,
  CURRENCY_CODE,
  DEFAULT_PAGE_LIMIT,
  ERROR_CODES,
  EXPENSE_CATEGORIES,
  GROUP_ROLES,
  MAX_AMOUNT_PAISE,
  MAX_PAGE_LIMIT,
  RECURRENCE_CADENCES,
} from './constants';
import { isValidCalendarDate, isValidYearMonth } from './calendar';

import { z } from 'zod';

const errorCodeValues = Object.values(ERROR_CODES) as [
  (typeof ERROR_CODES)[keyof typeof ERROR_CODES],
  ...(typeof ERROR_CODES)[keyof typeof ERROR_CODES][],
];

export const entityIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .refine((val) => !val.startsWith('$') && !val.includes('.'), {
    error: 'Invalid identifier',
  });

export const calendarDateSchema = z
  .string()
  .refine(isValidCalendarDate, { error: 'Date must be a valid YYYY-MM-DD calendar date' });

export const yearMonthSchema = z
  .string()
  .refine(isValidYearMonth, { error: 'Month must be a valid YYYY-MM value' });

export const positivePaiseSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_AMOUNT_PAISE);

export const nonNegativePaiseSchema = z
  .number()
  .int()
  .min(0)
  .max(MAX_AMOUNT_PAISE);

export const basisPointsSchema = z
  .number()
  .int()
  .min(0)
  .max(BASIS_POINTS_TOTAL);

export const weightSchema = z
  .number()
  .int()
  .min(1)
  .max(1_000_000_000);

export const equalSplitSchema = z
  .object({
    mode: z.literal('equal'),
    participantIds: z.array(entityIdSchema).min(1),
  })
  .strict();

export const exactSplitShareInputSchema = z
  .object({
    userId: entityIdSchema,
    amountPaise: nonNegativePaiseSchema,
  })
  .strict();

export const exactSplitSchema = z
  .object({
    mode: z.literal('exact'),
    shares: z.array(exactSplitShareInputSchema).min(1),
  })
  .strict();

export const percentSplitShareInputSchema = z
  .object({
    userId: entityIdSchema,
    basisPoints: basisPointsSchema,
  })
  .strict();

export const percentSplitSchema = z
  .object({
    mode: z.literal('percent'),
    shares: z.array(percentSplitShareInputSchema).min(1),
  })
  .strict();

export const weightSplitShareInputSchema = z
  .object({
    userId: entityIdSchema,
    weight: weightSchema,
  })
  .strict();

export const sharesSplitSchema = z
  .object({
    mode: z.literal('shares'),
    shares: z.array(weightSplitShareInputSchema).min(1),
  })
  .strict();

export const splitDefinitionSchema = z.discriminatedUnion('mode', [
  equalSplitSchema,
  exactSplitSchema,
  percentSplitSchema,
  sharesSplitSchema,
]);

export const materializedShareSchema = z
  .object({
    userId: entityIdSchema,
    amountPaise: nonNegativePaiseSchema,
  })
  .strict();

export const registerInputSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    email: z.email().trim().toLowerCase().max(160),
    password: z.string().min(8).max(128),
  })
  .strict();

export const loginInputSchema = z
  .object({
    email: z.email().trim().toLowerCase().max(160),
    password: z.string().min(1).max(128),
  })
  .strict();

export const userPublicSchema = z
  .object({
    id: entityIdSchema,
    name: z.string(),
    email: z.email(),
    createdAt: z.string(),
  })
  .strict();

export const createGroupInputSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
  })
  .strict();

export const joinGroupInputSchema = z
  .object({
    inviteCode: z.string().trim().min(4).max(32),
  })
  .strict();

export const groupMemberSchema = z
  .object({
    userId: entityIdSchema,
    name: z.string(),
    email: z.email(),
    role: z.enum(GROUP_ROLES),
    joinedAt: z.string(),
  })
  .strict();

export const groupSummarySchema = z
  .object({
    id: entityIdSchema,
    name: z.string(),
    inviteCode: z.string(),
    role: z.enum(GROUP_ROLES),
    memberCount: z.number().int().min(1),
    createdAt: z.string(),
  })
  .strict();

export const groupDetailSchema = z
  .object({
    id: entityIdSchema,
    name: z.string(),
    inviteCode: z.string(),
    createdBy: entityIdSchema,
    members: z.array(groupMemberSchema),
    createdAt: z.string(),
  })
  .strict();

const expenseBaseFields = {
  payerId: entityIdSchema,
  amountPaise: positivePaiseSchema,
  description: z.string().trim().min(1).max(200),
  category: z.enum(EXPENSE_CATEGORIES),
  date: calendarDateSchema,
  split: splitDefinitionSchema,
  receiptNote: z.string().trim().min(1).max(500).optional(),
};

export const createExpenseInputSchema = z.object(expenseBaseFields).strict();

export const replaceExpenseInputSchema = z
  .object({
    ...expenseBaseFields,
    reason: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export const voidEntryInputSchema = z
  .object({
    reason: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export const createSettlementInputSchema = z
  .object({
    fromUserId: entityIdSchema,
    toUserId: entityIdSchema,
    amountPaise: positivePaiseSchema,
    date: calendarDateSchema,
    note: z.string().trim().min(1).max(200).optional(),
  })
  .strict()
  .refine((data) => data.fromUserId !== data.toUserId, {
    error: 'Settlement payer and recipient must be different members',
    path: ['toUserId'],
  });

export const expenseListQuerySchema = z
  .object({
    cursor: z.string().trim().min(1).max(256).optional(),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
    payerId: entityIdSchema.optional(),
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    from: calendarDateSchema.optional(),
    to: calendarDateSchema.optional(),
    includeVoided: z
      .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
      .optional(),
  })
  .strict();

export const expenseLedgerEntrySchema = z
  .object({
    id: entityIdSchema,
    type: z.literal('expense'),
    groupId: entityIdSchema,
    currency: z.literal(CURRENCY_CODE),
    date: calendarDateSchema,
    payerId: entityIdSchema,
    amountPaise: positivePaiseSchema,
    split: splitDefinitionSchema,
    shares: z.array(materializedShareSchema).min(1),
    description: z.string(),
    category: z.enum(EXPENSE_CATEGORIES),
    receiptNote: z.string().optional(),
    recurringBillId: entityIdSchema.optional(),
    recurringPeriod: calendarDateSchema.optional(),
    createdBy: entityIdSchema,
    createdAt: z.string(),
  })
  .strict();

export const settlementLedgerEntrySchema = z
  .object({
    id: entityIdSchema,
    type: z.literal('settlement'),
    groupId: entityIdSchema,
    currency: z.literal(CURRENCY_CODE),
    date: calendarDateSchema,
    fromUserId: entityIdSchema,
    toUserId: entityIdSchema,
    amountPaise: positivePaiseSchema,
    note: z.string().optional(),
    createdBy: entityIdSchema,
    createdAt: z.string(),
  })
  .strict();

export const reversalLedgerEntrySchema = z
  .object({
    id: entityIdSchema,
    type: z.literal('reversal'),
    groupId: entityIdSchema,
    date: calendarDateSchema,
    reversesEntryId: entityIdSchema,
    reason: z.string().optional(),
    createdBy: entityIdSchema,
    createdAt: z.string(),
  })
  .strict();

export const ledgerEntrySchema = z.discriminatedUnion('type', [
  expenseLedgerEntrySchema,
  settlementLedgerEntrySchema,
  reversalLedgerEntrySchema,
]);

const recurringBillBaseFields = {
  payerId: entityIdSchema,
  amountPaise: positivePaiseSchema,
  description: z.string().trim().min(1).max(200),
  category: z.enum(EXPENSE_CATEGORIES),
  split: splitDefinitionSchema,
  cadence: z.enum(RECURRENCE_CADENCES),
  dayOfMonth: z.number().int().min(1).max(31).optional(),
  startDate: calendarDateSchema,
  isActive: z.boolean().default(true),
};

export const createRecurringBillInputSchema = z
  .object(recurringBillBaseFields)
  .strict()
  .superRefine((val, ctx) => {
    if (val.cadence === 'monthly' && val.dayOfMonth === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'dayOfMonth is required for monthly recurring bills',
        path: ['dayOfMonth'],
      });
    }
    if (val.cadence === 'weekly' && val.dayOfMonth !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'dayOfMonth must not be set for weekly recurring bills',
        path: ['dayOfMonth'],
      });
    }
  });

export const updateRecurringBillInputSchema = z
  .object({
    payerId: entityIdSchema.optional(),
    amountPaise: positivePaiseSchema.optional(),
    description: z.string().trim().min(1).max(200).optional(),
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    split: splitDefinitionSchema.optional(),
    cadence: z.enum(RECURRENCE_CADENCES).optional(),
    dayOfMonth: z.number().int().min(1).max(31).optional(),
    startDate: calendarDateSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const recurringBillSchema = z
  .object({
    id: entityIdSchema,
    groupId: entityIdSchema,
    payerId: entityIdSchema,
    amountPaise: positivePaiseSchema,
    description: z.string(),
    category: z.enum(EXPENSE_CATEGORIES),
    split: splitDefinitionSchema,
    cadence: z.enum(RECURRENCE_CADENCES),
    dayOfMonth: z.number().int().min(1).max(31).optional(),
    startDate: calendarDateSchema,
    isActive: z.boolean(),
    createdBy: entityIdSchema,
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();

export const simplifiedTransferSchema = z
  .object({
    fromUserId: entityIdSchema,
    toUserId: entityIdSchema,
    amountPaise: positivePaiseSchema,
  })
  .strict();

export const memberBalanceSchema = z
  .object({
    userId: entityIdSchema,
    paidPaise: z.number().int().min(0),
    owedPaise: z.number().int().min(0),
    settledOutPaise: z.number().int().min(0),
    settledInPaise: z.number().int().min(0),
    netPaise: z.number().int(),
  })
  .strict();

export const groupBalancesResponseSchema = z
  .object({
    balances: z.array(memberBalanceSchema),
    simplifiedTransfers: z.array(simplifiedTransferSchema),
  })
  .strict();

export const statementQuerySchema = z
  .object({
    month: yearMonthSchema,
  })
  .strict();

export const statementCategoryRowSchema = z
  .object({
    category: z.enum(EXPENSE_CATEGORIES),
    totalPaise: z.number().int().min(0),
    count: z.number().int().min(0),
  })
  .strict();

export const statementMemberRowSchema = z
  .object({
    userId: entityIdSchema,
    paidPaise: z.number().int().min(0),
    owedPaise: z.number().int().min(0),
    netPaise: z.number().int(),
  })
  .strict();

export const statementDayRowSchema = z
  .object({
    date: calendarDateSchema,
    totalPaise: z.number().int().min(0),
    count: z.number().int().min(0),
  })
  .strict();

export const monthlyStatementSchema = z
  .object({
    month: yearMonthSchema,
    byCategory: z.array(statementCategoryRowSchema),
    byMember: z.array(statementMemberRowSchema),
    byDay: z.array(statementDayRowSchema),
    entryCount: z.number().int().min(0),
  })
  .strict();

export const activityQuerySchema = z
  .object({
    cursor: z.string().trim().min(1).max(256).optional(),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
  })
  .strict();

export const activityItemSchema = z
  .object({
    id: entityIdSchema,
    groupId: entityIdSchema,
    type: z.enum(ACTIVITY_EVENT_TYPES),
    actorId: entityIdSchema,
    entryId: entityIdSchema.optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    createdAt: z.string(),
  })
  .strict();

export const apiErrorBodySchema = z
  .object({
    error: z
      .object({
        code: z.enum(errorCodeValues),
        message: z.string(),
        details: z.unknown().optional(),
      })
      .strict(),
  })
  .strict();

export type SplitDefinition = z.infer<typeof splitDefinitionSchema>;
export type MaterializedShare = z.infer<typeof materializedShareSchema>;
export type RegisterInput = z.infer<typeof registerInputSchema>;
export type LoginInput = z.infer<typeof loginInputSchema>;
export type UserPublic = z.infer<typeof userPublicSchema>;
export type CreateGroupInput = z.infer<typeof createGroupInputSchema>;
export type JoinGroupInput = z.infer<typeof joinGroupInputSchema>;
export type GroupMember = z.infer<typeof groupMemberSchema>;
export type GroupSummary = z.infer<typeof groupSummarySchema>;
export type GroupDetail = z.infer<typeof groupDetailSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseInputSchema>;
export type ReplaceExpenseInput = z.infer<typeof replaceExpenseInputSchema>;
export type VoidEntryInput = z.infer<typeof voidEntryInputSchema>;
export type CreateSettlementInput = z.infer<typeof createSettlementInputSchema>;
export type ExpenseListQuery = z.infer<typeof expenseListQuerySchema>;
export type ExpenseLedgerEntry = z.infer<typeof expenseLedgerEntrySchema>;
export type SettlementLedgerEntry = z.infer<typeof settlementLedgerEntrySchema>;
export type ReversalLedgerEntry = z.infer<typeof reversalLedgerEntrySchema>;
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;
export type CreateRecurringBillInput = z.infer<typeof createRecurringBillInputSchema>;
export type UpdateRecurringBillInput = z.infer<typeof updateRecurringBillInputSchema>;
export type RecurringBill = z.infer<typeof recurringBillSchema>;
export type SimplifiedTransfer = z.infer<typeof simplifiedTransferSchema>;
export type MemberBalance = z.infer<typeof memberBalanceSchema>;
export type GroupBalancesResponse = z.infer<typeof groupBalancesResponseSchema>;
export type StatementQuery = z.infer<typeof statementQuerySchema>;
export type StatementCategoryRow = z.infer<typeof statementCategoryRowSchema>;
export type StatementMemberRow = z.infer<typeof statementMemberRowSchema>;
export type StatementDayRow = z.infer<typeof statementDayRowSchema>;
export type MonthlyStatement = z.infer<typeof monthlyStatementSchema>;
export type ActivityQuery = z.infer<typeof activityQuerySchema>;
export type ActivityItem = z.infer<typeof activityItemSchema>;
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;
