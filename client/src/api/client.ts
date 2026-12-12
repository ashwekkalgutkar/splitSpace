import {
  ERROR_CODES,
  apiErrorBodySchema,
  type ActivityItem,
  type CreateExpenseInput,
  type CreateGroupInput,
  type CreateRecurringBillInput,
  type CreateSettlementInput,
  type ErrorCode,
  type ExpenseCategory,
  type ExpenseLedgerEntry,
  type GroupBalancesResponse,
  type GroupDetail,
  type GroupMember,
  type GroupSummary,
  type JoinGroupInput,
  type LoginInput,
  type MonthlyStatement,
  type RecurringBill,
  type RegisterInput,
  type ReplaceExpenseInput,
  type ReversalLedgerEntry,
  type SettlementLedgerEntry,
  type UpdateRecurringBillInput,
  type UserPublic,
  type VoidEntryInput,
} from '@splitspace/shared';

import { COPY } from '../copy';

export type ExpenseView = ExpenseLedgerEntry & {
  readonly isVoided: boolean;
  readonly reversedByEntryId?: string;
};

export type SettlementView = SettlementLedgerEntry & {
  readonly isVoided: boolean;
  readonly reversedByEntryId?: string;
};

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: unknown;

  public constructor(statusCode: number, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `khata-${String(Date.now())}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatApiErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (err.code === ERROR_CODES.IDEMPOTENCY_KEY_REUSED) {
      return COPY.errors.idempotencyReused;
    }
    if (err.code === ERROR_CODES.ALREADY_REVERSED) {
      return COPY.errors.alreadyReversed;
    }
    return err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return COPY.errors.genericLoadError;
}

async function requestJson<T>(
  path: string,
  options: {
    readonly method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    readonly body?: unknown;
    readonly idempotencyKey?: string;
  } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET') {
    headers['Idempotency-Key'] = options.idempotencyKey ?? generateIdempotencyKey();
  }

  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'include',
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const text = await response.text();
  const parsedJson: unknown = text.length > 0 ? JSON.parse(text) : {};

  if (!response.ok) {
    const errBody = apiErrorBodySchema.safeParse(parsedJson);
    if (errBody.success) {
      throw new ApiClientError(
        response.status,
        errBody.data.error.code,
        errBody.data.error.message,
        errBody.data.error.details,
      );
    }
    throw new ApiClientError(
      response.status,
      ERROR_CODES.INTERNAL_ERROR,
      response.statusText || COPY.errors.genericLoadError,
    );
  }

  return parsedJson as T;
}

export interface ExpenseQueryParams {
  readonly cursor?: string | undefined;
  readonly limit?: number | undefined;
  readonly payerId?: string | undefined;
  readonly category?: ExpenseCategory | undefined;
  readonly from?: string | undefined;
  readonly to?: string | undefined;
  readonly includeVoided?: boolean | undefined;
}

export const apiClient = {
  async register(input: RegisterInput): Promise<UserPublic> {
    const res = await requestJson<{ data: { user: UserPublic } }>('/auth/register', {
      method: 'POST',
      body: input,
    });
    return res.data.user;
  },

  async login(input: LoginInput): Promise<UserPublic> {
    const res = await requestJson<{ data: { user: UserPublic } }>('/auth/login', {
      method: 'POST',
      body: input,
    });
    return res.data.user;
  },

  async logout(): Promise<void> {
    await requestJson<{ data: { loggedOut: boolean } }>('/auth/logout', {
      method: 'POST',
    });
  },

  async me(): Promise<UserPublic> {
    const res = await requestJson<{ data: { user: UserPublic } }>('/auth/me');
    return res.data.user;
  },

  async listGroups(): Promise<GroupSummary[]> {
    const res = await requestJson<{ data: GroupSummary[] }>('/groups');
    return res.data;
  },

  async createGroup(input: CreateGroupInput): Promise<GroupDetail> {
    const res = await requestJson<{ data: GroupDetail }>('/groups', {
      method: 'POST',
      body: input,
    });
    return res.data;
  },

  async joinGroup(input: JoinGroupInput): Promise<GroupDetail> {
    const res = await requestJson<{ data: GroupDetail }>('/groups/join', {
      method: 'POST',
      body: input,
    });
    return res.data;
  },

  async getGroup(groupId: string): Promise<GroupDetail> {
    const res = await requestJson<{ data: GroupDetail }>(`/groups/${groupId}`);
    return res.data;
  },

  async getGroupMembers(groupId: string): Promise<GroupMember[]> {
    const res = await requestJson<{ data: GroupMember[] }>(`/groups/${groupId}/members`);
    return res.data;
  },

  async listExpenses(
    groupId: string,
    params: ExpenseQueryParams = {},
  ): Promise<{ data: ExpenseView[]; nextCursor: string | null }> {
    const search = new URLSearchParams();
    if (params.cursor !== undefined) search.set('cursor', params.cursor);
    if (params.limit !== undefined) search.set('limit', String(params.limit));
    if (params.payerId !== undefined) search.set('payerId', params.payerId);
    if (params.category !== undefined) search.set('category', params.category);
    if (params.from !== undefined) search.set('from', params.from);
    if (params.to !== undefined) search.set('to', params.to);
    if (params.includeVoided !== undefined) {
      search.set('includeVoided', String(params.includeVoided));
    }
    const qs = search.toString();
    return requestJson<{ data: ExpenseView[]; nextCursor: string | null }>(
      `/groups/${groupId}/expenses${qs ? `?${qs}` : ''}`,
    );
  },

  async createExpense(
    groupId: string,
    input: CreateExpenseInput,
    idempotencyKey: string,
  ): Promise<ExpenseLedgerEntry> {
    const res = await requestJson<{ data: ExpenseLedgerEntry }>(`/groups/${groupId}/expenses`, {
      method: 'POST',
      body: input,
      idempotencyKey,
    });
    return res.data;
  },

  async voidExpense(
    expenseId: string,
    input: VoidEntryInput,
    idempotencyKey: string,
  ): Promise<ReversalLedgerEntry> {
    const res = await requestJson<{ data: ReversalLedgerEntry }>(`/expenses/${expenseId}/void`, {
      method: 'POST',
      body: input,
      idempotencyKey,
    });
    return res.data;
  },

  async replaceExpense(
    expenseId: string,
    input: ReplaceExpenseInput,
    idempotencyKey: string,
  ): Promise<{ reversal: ReversalLedgerEntry; expense: ExpenseLedgerEntry }> {
    const res = await requestJson<{
      data: { reversal: ReversalLedgerEntry; expense: ExpenseLedgerEntry };
    }>(`/expenses/${expenseId}/replace`, {
      method: 'POST',
      body: input,
      idempotencyKey,
    });
    return res.data;
  },

  async getBalances(groupId: string): Promise<GroupBalancesResponse> {
    const res = await requestJson<{ data: GroupBalancesResponse }>(`/groups/${groupId}/balances`);
    return res.data;
  },

  async listSettlements(groupId: string): Promise<SettlementView[]> {
    const res = await requestJson<{ data: SettlementView[] }>(`/groups/${groupId}/settlements`);
    return res.data;
  },

  async createSettlement(
    groupId: string,
    input: CreateSettlementInput,
    idempotencyKey: string,
  ): Promise<SettlementLedgerEntry> {
    const res = await requestJson<{ data: SettlementLedgerEntry }>(
      `/groups/${groupId}/settlements`,
      {
        method: 'POST',
        body: input,
        idempotencyKey,
      },
    );
    return res.data;
  },

  async voidSettlement(
    settlementId: string,
    input: VoidEntryInput,
    idempotencyKey: string,
  ): Promise<ReversalLedgerEntry> {
    const res = await requestJson<{ data: ReversalLedgerEntry }>(
      `/settlements/${settlementId}/void`,
      {
        method: 'POST',
        body: input,
        idempotencyKey,
      },
    );
    return res.data;
  },

  async listRecurring(groupId: string): Promise<RecurringBill[]> {
    const res = await requestJson<{ data: RecurringBill[] }>(`/groups/${groupId}/recurring`);
    return res.data;
  },

  async createRecurring(groupId: string, input: CreateRecurringBillInput): Promise<RecurringBill> {
    const res = await requestJson<{ data: RecurringBill }>(`/groups/${groupId}/recurring`, {
      method: 'POST',
      body: input,
    });
    return res.data;
  },

  async updateRecurring(
    groupId: string,
    billId: string,
    input: UpdateRecurringBillInput,
  ): Promise<RecurringBill> {
    const res = await requestJson<{ data: RecurringBill }>(
      `/groups/${groupId}/recurring/${billId}`,
      {
        method: 'PATCH',
        body: input,
      },
    );
    return res.data;
  },

  async deleteRecurring(groupId: string, billId: string): Promise<{ deletedId: string }> {
    const res = await requestJson<{ data: { deletedId: string } }>(
      `/groups/${groupId}/recurring/${billId}`,
      {
        method: 'DELETE',
      },
    );
    return res.data;
  },

  async materializeRecurring(
    groupId: string,
  ): Promise<{ materializedCount: number; createdEntries: ExpenseLedgerEntry[] }> {
    const res = await requestJson<{
      data: { materializedCount: number; createdEntries: ExpenseLedgerEntry[] };
    }>(`/groups/${groupId}/recurring/materialize`, {
      method: 'POST',
    });
    return res.data;
  },

  async getStatement(groupId: string, month: string): Promise<MonthlyStatement> {
    const res = await requestJson<{ data: MonthlyStatement }>(
      `/groups/${groupId}/statement?month=${encodeURIComponent(month)}`,
    );
    return res.data;
  },

  async listActivity(
    groupId: string,
    params: { readonly cursor?: string; readonly limit?: number } = {},
  ): Promise<{ data: ActivityItem[]; nextCursor: string | null }> {
    const search = new URLSearchParams();
    if (params.cursor !== undefined) search.set('cursor', params.cursor);
    if (params.limit !== undefined) search.set('limit', String(params.limit));
    const qs = search.toString();
    return requestJson<{ data: ActivityItem[]; nextCursor: string | null }>(
      `/groups/${groupId}/activity${qs ? `?${qs}` : ''}`,
    );
  },
};
