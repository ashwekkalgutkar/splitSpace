import {
  EXPENSE_CATEGORIES,
  formatPaiseToRupees,
  monthBounds,
  type ExpenseCategory,
} from '@splitspace/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import {
  formatApiErrorMessage,
  generateIdempotencyKey,
  type ExpenseView,
} from '../api/client';
import {
  useBalancesQuery,
  useCurrentUser,
  useExpensesInfiniteQuery,
  useGroupQuery,
  useVoidExpenseMutation,
} from '../api/hooks';
import { KhataLayout } from '../components/KhataLayout';
import {
  Avatar,
  Button,
  Dialog,
  Input,
  Select,
  Skeleton,
  Stamp,
  useToast,
} from '../components/primitives';
import { COPY } from '../copy';

export function KhataPage() {
  const { groupId = '' } = useParams<{ groupId: string }>();
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [payerFilter, setPayerFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [includeVoided, setIncludeVoided] = useState<boolean>(false);
  const [searchText, setSearchText] = useState<string>('');
  const [selectedRowIdx, setSelectedRowIdx] = useState<number>(-1);
  const [voidTarget, setVoidTarget] = useState<ExpenseView | null>(null);
  const [voidReason, setVoidReason] = useState<string>('');
  const [voidKey, setVoidKey] = useState<string>(() => generateIdempotencyKey());

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const rowRefs = useRef<Array<HTMLLIElement | null>>([]);

  const meQuery = useCurrentUser();
  const groupQuery = useGroupQuery(groupId);
  const balancesQuery = useBalancesQuery(groupId);
  const voidMutation = useVoidExpenseMutation(groupId);

  const monthRange = useMemo(() => {
    if (!/^\d{4}-\d{2}$/.test(monthFilter)) {
      return undefined;
    }
    return monthBounds(monthFilter);
  }, [monthFilter]);

  const expensesQuery = useExpensesInfiniteQuery(groupId, {
    payerId: payerFilter !== 'all' ? payerFilter : undefined,
    category:
      categoryFilter !== 'all' ? (categoryFilter as ExpenseCategory) : undefined,
    from: monthRange?.start,
    to: monthRange?.end,
    includeVoided,
  });

  const memberMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of groupQuery.data?.members ?? []) {
      map.set(m.userId, m.name);
    }
    return map;
  }, [groupQuery.data?.members]);

  const allExpenses = useMemo(() => {
    const flat = expensesQuery.data?.pages.flatMap((p) => p.data) ?? [];
    if (searchText.trim().length === 0) {
      return flat;
    }
    const q = searchText.trim().toLowerCase();
    return flat.filter((item) => item.description.toLowerCase().includes(q));
  }, [expensesQuery.data?.pages, searchText]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target;
      const isInput =
        target instanceof HTMLElement &&
        ['input', 'textarea', 'select'].includes(target.tagName.toLowerCase());
      if (isInput || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'j' && allExpenses.length > 0) {
        e.preventDefault();
        const next = Math.min(allExpenses.length - 1, selectedRowIdx + 1);
        setSelectedRowIdx(next);
        rowRefs.current[next]?.focus();
      } else if (e.key === 'k' && allExpenses.length > 0) {
        e.preventDefault();
        const next = Math.max(0, selectedRowIdx - 1);
        setSelectedRowIdx(next);
        rowRefs.current[next]?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => { window.removeEventListener('keydown', onKeyDown); };
  }, [allExpenses.length, selectedRowIdx]);

  const myBalance = useMemo(() => {
    const myId = meQuery.data?.id;
    if (myId === undefined) return 0;
    return balancesQuery.data?.balances.find((b) => b.userId === myId)?.netPaise ?? 0;
  }, [balancesQuery.data?.balances, meQuery.data?.id]);

  const myRole = useMemo(() => {
    const myId = meQuery.data?.id;
    return groupQuery.data?.members.find((m) => m.userId === myId)?.role ?? 'member';
  }, [groupQuery.data?.members, meQuery.data?.id]);

  const allSettled = useMemo(() => {
    const rows = balancesQuery.data?.balances ?? [];
    return rows.length > 0 && rows.every((b) => b.netPaise === 0);
  }, [balancesQuery.data?.balances]);

  function handleConfirmVoid() {
    if (voidTarget === null) return;
    voidMutation.mutate(
      {
        expenseId: voidTarget.id,
        input: voidReason.trim().length > 0 ? { reason: voidReason.trim() } : {},
        idempotencyKey: voidKey,
      },
      {
        onSuccess: () => {
          pushToast({ title: 'Entry voided', description: COPY.khata.voidedNote });
          setVoidTarget(null);
          setVoidReason('');
          setVoidKey(generateIdempotencyKey());
        },
        onError: (err) => {
          setVoidKey(generateIdempotencyKey());
          pushToast({
            title: 'Could not void entry',
            description: formatApiErrorMessage(err),
            tone: 'error',
          });
        },
      },
    );
  }

  return (
    <KhataLayout houseName={groupQuery.data?.name} inviteCode={groupQuery.data?.inviteCode}>
      <section className="halftone-panel" style={{ marginBottom: '1.5rem' }}>
        {balancesQuery.isLoading ? (
          <Skeleton rows={3} />
        ) : balancesQuery.isError ? (
          <div role="alert">
            <p>{formatApiErrorMessage(balancesQuery.error)}</p>
            <Button onClick={() => void balancesQuery.refetch()}>{COPY.errors.retryCta}</Button>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '1rem',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '0.78rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: 'var(--ink-muted)',
                  fontWeight: 700,
                }}
              >
                {myBalance > 0
                  ? `${COPY.khata.owedToYouLabel} ←`
                  : myBalance < 0
                    ? `${COPY.khata.youOweLabel} →`
                    : COPY.khata.settledLabel}
              </div>
              <div
                className="mono-num"
                style={{
                  fontSize: 'clamp(2rem, 6vw, 3.1rem)',
                  fontWeight: 700,
                  color:
                    myBalance > 0
                      ? 'var(--cobalt)'
                      : myBalance < 0
                        ? 'var(--sindoor)'
                        : 'var(--ink)',
                  lineHeight: 1.1,
                }}
              >
                {formatPaiseToRupees(Math.abs(myBalance))}
              </div>
              {allSettled ? (
                <p style={{ margin: '0.4rem 0 0', fontWeight: 600 }}>{COPY.khata.settledNote}</p>
              ) : null}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'flex-end' }}>
              {allSettled ? (
                <Stamp label={COPY.stamps.barabar} seedId={groupId} tone="cobalt" />
              ) : (
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <Link to={`/houses/${groupId}/add`} className="khata-btn khata-btn--primary">
                    {COPY.nav.add}
                  </Link>
                  <Link to={`/houses/${groupId}/settle`} className="khata-btn khata-btn--cobalt">
                    {COPY.nav.settle}
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}

        {(balancesQuery.data?.simplifiedTransfers ?? []).length > 0 ? (
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              margin: '1rem 0 0',
              borderTop: '1px solid var(--rule)',
              paddingTop: '0.75rem',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.75rem 1.5rem',
            }}
          >
            {(balancesQuery.data?.simplifiedTransfers ?? []).map((t) => (
              <li
                key={`${t.fromUserId}-${t.toUserId}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.9rem' }}
              >
                <span>{memberMap.get(t.fromUserId) ?? t.fromUserId}</span>
                <span aria-hidden="true">→</span>
                <span>{memberMap.get(t.toUserId) ?? t.toUserId}</span>
                <span className="mono-num" style={{ fontWeight: 700, color: 'var(--sindoor)' }}>
                  {formatPaiseToRupees(t.amountPaise)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section
        aria-label="Ledger filters"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '0.85rem',
          marginBottom: '1rem',
          alignItems: 'end',
        }}
      >
        <Input
          ref={searchInputRef}
          label="Filter description (/)"
          value={searchText}
          onChange={(e) => { setSearchText(e.target.value); }}
          placeholder="Search entry..."
        />
        <Select
          label={COPY.khata.filterPayerLabel}
          value={payerFilter}
          onValueChange={setPayerFilter}
          options={[
            { value: 'all', label: COPY.khata.allFilterOption },
            ...(groupQuery.data?.members ?? []).map((m) => ({
              value: m.userId,
              label: m.name,
            })),
          ]}
        />
        <Select
          label={COPY.khata.filterCategoryLabel}
          value={categoryFilter}
          onValueChange={setCategoryFilter}
          options={[
            { value: 'all', label: COPY.khata.allFilterOption },
            ...EXPENSE_CATEGORIES.map((cat) => ({
              value: cat,
              label: COPY.categories[cat],
            })),
          ]}
        />
        <Input
          label={COPY.khata.filterMonthLabel}
          type="month"
          value={monthFilter}
          onChange={(e) => { setMonthFilter(e.target.value); }}
          mono
        />
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontSize: '0.875rem',
            cursor: 'pointer',
            paddingBottom: '0.45rem',
          }}
        >
          <input
            type="checkbox"
            checked={includeVoided}
            onChange={(e) => { setIncludeVoided(e.target.checked); }}
          />
          <span>{COPY.khata.includeVoidedLabel}</span>
        </label>
      </section>

      {expensesQuery.isLoading ? (
        <div className="ruled-ledger" style={{ padding: '1rem 0 1rem 3.25rem' }}>
          <Skeleton rows={6} />
        </div>
      ) : expensesQuery.isError ? (
        <div className="halftone-panel" role="alert">
          <p>{formatApiErrorMessage(expensesQuery.error)}</p>
          <Button onClick={() => void expensesQuery.refetch()}>{COPY.errors.retryCta}</Button>
        </div>
      ) : allExpenses.length === 0 ? (
        <div className="halftone-panel">
          <p style={{ margin: 0 }}>{COPY.khata.empty}</p>
        </div>
      ) : (
        <>
          <ul
            className="ruled-ledger"
            style={{ listStyle: 'none', margin: 0, paddingTop: 0, paddingBottom: 0, paddingRight: 0 }}
          >
            {allExpenses.map((entry, idx) => {
              const payerName = memberMap.get(entry.payerId) ?? 'Member';
              const canModify =
                !entry.isVoided &&
                (myRole === 'owner' || meQuery.data?.id === entry.createdBy);

              return (
                <li
                  key={entry.id}
                  ref={(el) => {
                    rowRefs.current[idx] = el;
                  }}
                  tabIndex={0}
                  className="row-reveal"
                  style={{
                    animationDelay: `${String(Math.min(idx, 12) * 40)}ms`,
                    minHeight: '48px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    padding: '0.55rem 0.4rem 0.55rem 0',
                    borderBottom: '1px solid var(--rule)',
                    backgroundColor:
                      selectedRowIdx === idx ? 'var(--paper-2)' : 'transparent',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                    <Avatar name={payerName} size={26} />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          textDecoration: entry.isVoided ? 'line-through' : 'none',
                          color: entry.isVoided ? 'var(--ink-muted)' : 'var(--ink)',
                        }}
                      >
                        {entry.description}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                        <span className="mono-num">{entry.date}</span> · {payerName} paid ·{' '}
                        {COPY.categories[entry.category]} · {entry.shares.length} ways (
                        {entry.split.mode})
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                    {entry.isVoided ? (
                      <Stamp label={COPY.stamps.void} seedId={entry.id} tone="sindoor" />
                    ) : null}
                    <span
                      className="mono-num"
                      style={{
                        fontWeight: 700,
                        fontSize: '1.05rem',
                        textDecoration: entry.isVoided ? 'line-through' : 'none',
                        color: entry.payerId === meQuery.data?.id ? 'var(--cobalt)' : 'var(--ink)',
                      }}
                    >
                      {formatPaiseToRupees(entry.amountPaise)}
                    </span>
                    {canModify ? (
                      <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            void navigate(`/houses/${groupId}/add?replaceId=${entry.id}`);
                          }}
                        >
                          {COPY.khata.replaceAction}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setVoidKey(generateIdempotencyKey());
                            setVoidTarget(entry);
                          }}
                        >
                          {COPY.khata.voidAction}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          {expensesQuery.hasNextPage ? (
            <div style={{ marginTop: '1rem' }}>
              <Button
                variant="secondary"
                disabled={expensesQuery.isFetchingNextPage}
                onClick={() => void expensesQuery.fetchNextPage()}
              >
                {COPY.khata.loadMore}
              </Button>
            </div>
          ) : null}
        </>
      )}

      <Dialog
        open={voidTarget !== null}
        onOpenChange={(open) => {
          if (!open) setVoidTarget(null);
        }}
        title={COPY.khata.voidAction}
        description={COPY.khata.voidedNote}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <Input
            label={COPY.khata.voidReasonLabel}
            value={voidReason}
            onChange={(e) => { setVoidReason(e.target.value); }}
          />
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <Button
              variant="primary"
              disabled={voidMutation.isPending}
              onClick={handleConfirmVoid}
            >
              {COPY.khata.voidAction}
            </Button>
            <Button variant="secondary" onClick={() => { setVoidTarget(null); }}>
              Cancel
            </Button>
          </div>
        </div>
      </Dialog>
    </KhataLayout>
  );
}
