import { formatPaiseToRupees, type ActivityItem } from '@splitspace/shared';
import { useMemo } from 'react';
import { useParams } from 'react-router-dom';

import { formatApiErrorMessage } from '../api/client';
import { useActivityInfiniteQuery, useGroupQuery } from '../api/hooks';
import { KhataLayout } from '../components/KhataLayout';
import { Avatar, Button, Skeleton } from '../components/primitives';
import { COPY } from '../copy';

function describeActivity(item: ActivityItem, memberMap: ReadonlyMap<string, string>): string {
  const actor = memberMap.get(item.actorId) ?? 'Member';
  const meta = item.metadata ?? {};
  const amount =
    typeof meta.amountPaise === 'number' ? ` (${formatPaiseToRupees(meta.amountPaise)})` : '';
  const desc = typeof meta.description === 'string' ? ` — ${meta.description}` : '';

  switch (item.type) {
    case 'group_created':
      return `${actor} opened the house khata`;
    case 'member_joined':
      return `${actor} joined the house`;
    case 'expense_added':
      return `${actor} recorded an expense${desc}${amount}`;
    case 'expense_voided':
      return `${actor} voided an expense${desc}${amount}`;
    case 'expense_replaced':
      return `${actor} replaced an expense${desc}${amount}`;
    case 'settlement_recorded':
      return `${actor} recorded a settlement${amount}`;
    case 'settlement_voided':
      return `${actor} voided a settlement${amount}`;
    case 'recurring_created':
      return `${actor} scheduled recurring bill${desc}`;
    case 'recurring_updated':
      return `${actor} updated recurring bill${desc}`;
    case 'recurring_deleted':
      return `${actor} removed recurring bill${desc}`;
    case 'recurring_materialized':
      return `Recurring bill posted${desc}${amount}`;
  }
}

export function PassbookPage() {
  const { groupId = '' } = useParams<{ groupId: string }>();
  const groupQuery = useGroupQuery(groupId);
  const activityQuery = useActivityInfiniteQuery(groupId);

  const memberMap = useMemo(
    () => new Map((groupQuery.data?.members ?? []).map((m) => [m.userId, m.name])),
    [groupQuery.data?.members],
  );

  const items = activityQuery.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <KhataLayout houseName={groupQuery.data?.name} inviteCode={groupQuery.data?.inviteCode}>
      <h1 className="riso-heading" data-text={COPY.passbook.title} style={{ fontSize: '2rem' }}>
        {COPY.passbook.title}
      </h1>
      <p style={{ color: 'var(--ink-muted)' }}>{COPY.passbook.subtitle}</p>

      {activityQuery.isLoading ? (
        <div className="ruled-ledger" style={{ padding: '1rem 0 1rem 3.25rem' }}>
          <Skeleton rows={5} />
        </div>
      ) : activityQuery.isError ? (
        <div className="halftone-panel" role="alert">
          <p>{formatApiErrorMessage(activityQuery.error)}</p>
          <Button onClick={() => void activityQuery.refetch()}>{COPY.errors.retryCta}</Button>
        </div>
      ) : items.length === 0 ? (
        <div className="halftone-panel">{COPY.passbook.empty}</div>
      ) : (
        <>
          <ul className="ruled-ledger" style={{ listStyle: 'none', margin: 0, paddingRight: 0 }}>
            {items.map((item, idx) => {
              const actorName = memberMap.get(item.actorId) ?? 'Member';
              return (
                <li
                  key={item.id}
                  className="row-reveal"
                  style={{
                    animationDelay: `${String(Math.min(idx, 12) * 40)}ms`,
                    minHeight: '48px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.75rem',
                    padding: '0.55rem 0',
                    borderBottom: '1px solid var(--rule)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <Avatar name={actorName} size={22} />
                    <span>{describeActivity(item, memberMap)}</span>
                  </div>
                  <span className="mono-num" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                    {item.createdAt.slice(0, 10)}
                  </span>
                </li>
              );
            })}
          </ul>

          {activityQuery.hasNextPage ? (
            <div style={{ marginTop: '1rem' }}>
              <Button
                variant="secondary"
                disabled={activityQuery.isFetchingNextPage}
                onClick={() => void activityQuery.fetchNextPage()}
              >
                {COPY.passbook.loadMore}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </KhataLayout>
  );
}
