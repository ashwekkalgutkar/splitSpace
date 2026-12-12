import type {
  CreateExpenseInput,
  CreateGroupInput,
  CreateRecurringBillInput,
  CreateSettlementInput,
  JoinGroupInput,
  LoginInput,
  RegisterInput,
  ReplaceExpenseInput,
  UpdateRecurringBillInput,
  VoidEntryInput,
} from '@splitspace/shared';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { apiClient, type ExpenseQueryParams } from './client';

export const queryKeys = {
  me: ['auth', 'me'] as const,
  groups: ['groups'] as const,
  group: (groupId: string) => ['groups', groupId] as const,
  balances: (groupId: string) => ['groups', groupId, 'balances'] as const,
  expenses: (groupId: string, filters: Omit<ExpenseQueryParams, 'cursor'>) =>
    ['groups', groupId, 'expenses', filters] as const,
  settlements: (groupId: string) => ['groups', groupId, 'settlements'] as const,
  recurring: (groupId: string) => ['groups', groupId, 'recurring'] as const,
  statement: (groupId: string, month: string) =>
    ['groups', groupId, 'statement', month] as const,
  activity: (groupId: string) => ['groups', groupId, 'activity'] as const,
};

export function useCurrentUser() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: () => apiClient.me(),
    retry: false,
  });
}

export function useLoginMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => apiClient.login(input),
    onSuccess: (user) => {
      qc.setQueryData(queryKeys.me, user);
    },
  });
}

export function useRegisterMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => apiClient.register(input),
    onSuccess: (user) => {
      qc.setQueryData(queryKeys.me, user);
    },
  });
}

export function useLogoutMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.logout(),
    onSuccess: () => {
      qc.clear();
    },
  });
}

export function useGroupsQuery() {
  return useQuery({
    queryKey: queryKeys.groups,
    queryFn: () => apiClient.listGroups(),
  });
}

export function useGroupQuery(groupId: string) {
  return useQuery({
    queryKey: queryKeys.group(groupId),
    queryFn: () => apiClient.getGroup(groupId),
    enabled: groupId.length > 0,
  });
}

export function useCreateGroupMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateGroupInput) => apiClient.createGroup(input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: queryKeys.groups });
    },
  });
}

export function useJoinGroupMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: JoinGroupInput) => apiClient.joinGroup(input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: queryKeys.groups });
    },
  });
}

export function useBalancesQuery(groupId: string) {
  return useQuery({
    queryKey: queryKeys.balances(groupId),
    queryFn: () => apiClient.getBalances(groupId),
    enabled: groupId.length > 0,
  });
}

export function useExpensesInfiniteQuery(
  groupId: string,
  filters: Omit<ExpenseQueryParams, 'cursor'>,
) {
  return useInfiniteQuery({
    queryKey: queryKeys.expenses(groupId, filters),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      apiClient.listExpenses(groupId, {
        ...filters,
        ...(pageParam !== undefined ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: groupId.length > 0,
  });
}

function invalidateGroupLedgerQueries(qc: ReturnType<typeof useQueryClient>, groupId: string) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['groups', groupId] }),
    qc.invalidateQueries({ queryKey: queryKeys.balances(groupId) }),
    qc.invalidateQueries({ queryKey: queryKeys.activity(groupId) }),
  ]);
}

export function useCreateExpenseMutation(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      readonly input: CreateExpenseInput;
      readonly idempotencyKey: string;
    }) => apiClient.createExpense(groupId, input, idempotencyKey),
    onSuccess: () => invalidateGroupLedgerQueries(qc, groupId),
  });
}

export function useVoidExpenseMutation(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      expenseId,
      input,
      idempotencyKey,
    }: {
      readonly expenseId: string;
      readonly input: VoidEntryInput;
      readonly idempotencyKey: string;
    }) => apiClient.voidExpense(expenseId, input, idempotencyKey),
    onSuccess: () => invalidateGroupLedgerQueries(qc, groupId),
  });
}

export function useReplaceExpenseMutation(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      expenseId,
      input,
      idempotencyKey,
    }: {
      readonly expenseId: string;
      readonly input: ReplaceExpenseInput;
      readonly idempotencyKey: string;
    }) => apiClient.replaceExpense(expenseId, input, idempotencyKey),
    onSuccess: () => invalidateGroupLedgerQueries(qc, groupId),
  });
}

export function useSettlementsQuery(groupId: string) {
  return useQuery({
    queryKey: queryKeys.settlements(groupId),
    queryFn: () => apiClient.listSettlements(groupId),
    enabled: groupId.length > 0,
  });
}

export function useCreateSettlementMutation(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      readonly input: CreateSettlementInput;
      readonly idempotencyKey: string;
    }) => apiClient.createSettlement(groupId, input, idempotencyKey),
    onSuccess: () => invalidateGroupLedgerQueries(qc, groupId),
  });
}

export function useVoidSettlementMutation(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      settlementId,
      input,
      idempotencyKey,
    }: {
      readonly settlementId: string;
      readonly input: VoidEntryInput;
      readonly idempotencyKey: string;
    }) => apiClient.voidSettlement(settlementId, input, idempotencyKey),
    onSuccess: () => invalidateGroupLedgerQueries(qc, groupId),
  });
}

export function useRecurringQuery(groupId: string) {
  return useQuery({
    queryKey: queryKeys.recurring(groupId),
    queryFn: () => apiClient.listRecurring(groupId),
    enabled: groupId.length > 0,
  });
}

export function useCreateRecurringMutation(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateRecurringBillInput) => apiClient.createRecurring(groupId, input),
    onSuccess: () => invalidateGroupLedgerQueries(qc, groupId),
  });
}

export function useUpdateRecurringMutation(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      billId,
      input,
    }: {
      readonly billId: string;
      readonly input: UpdateRecurringBillInput;
    }) => apiClient.updateRecurring(groupId, billId, input),
    onSuccess: () => invalidateGroupLedgerQueries(qc, groupId),
  });
}

export function useDeleteRecurringMutation(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (billId: string) => apiClient.deleteRecurring(groupId, billId),
    onSuccess: () => invalidateGroupLedgerQueries(qc, groupId),
  });
}

export function useMaterializeRecurringMutation(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.materializeRecurring(groupId),
    onSuccess: () => invalidateGroupLedgerQueries(qc, groupId),
  });
}

export function useStatementQuery(groupId: string, month: string) {
  return useQuery({
    queryKey: queryKeys.statement(groupId, month),
    queryFn: () => apiClient.getStatement(groupId, month),
    enabled: groupId.length > 0 && /^\d{4}-\d{2}$/.test(month),
  });
}

export function useActivityInfiniteQuery(groupId: string) {
  return useInfiniteQuery({
    queryKey: queryKeys.activity(groupId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      apiClient.listActivity(groupId, pageParam !== undefined ? { cursor: pageParam } : {}),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: groupId.length > 0,
  });
}
