import { formatPaiseToRupees, todayInKolkata } from '@splitspace/shared';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';

import { formatApiErrorMessage } from '../api/client';
import { useGroupQuery, useStatementQuery } from '../api/hooks';
import { KhataLayout } from '../components/KhataLayout';
import { Button, Input, Skeleton, Tally } from '../components/primitives';
import { COPY } from '../copy';

export function StatementPage() {
  const { groupId = '' } = useParams<{ groupId: string }>();
  const [month, setMonth] = useState(() => todayInKolkata().slice(0, 7));

  const groupQuery = useGroupQuery(groupId);
  const statementQuery = useStatementQuery(groupId, month);

  const memberMap = useMemo(
    () => new Map((groupQuery.data?.members ?? []).map((m) => [m.userId, m.name])),
    [groupQuery.data?.members],
  );

  const maxCategoryPaise = useMemo(() => {
    const rows = statementQuery.data?.byCategory ?? [];
    return rows.reduce((max, row) => Math.max(max, row.totalPaise), 1);
  }, [statementQuery.data?.byCategory]);

  return (
    <KhataLayout houseName={groupQuery.data?.name} inviteCode={groupQuery.data?.inviteCode}>
      <div
        className="no-print"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <h1 className="riso-heading" data-text={COPY.statement.title} style={{ fontSize: '2rem' }}>
          {COPY.statement.title}
        </h1>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-end' }}>
          <Input
            label="Month"
            type="month"
            value={month}
            onChange={(e) => { setMonth(e.target.value); }}
            mono
          />
          <Button variant="cobalt" onClick={() => { window.print(); }}>
            {COPY.statement.printCta}
          </Button>
        </div>
      </div>

      {statementQuery.isLoading ? (
        <Skeleton rows={6} />
      ) : statementQuery.isError ? (
        <div className="halftone-panel" role="alert">
          <p>{formatApiErrorMessage(statementQuery.error)}</p>
          <Button onClick={() => void statementQuery.refetch()}>{COPY.errors.retryCta}</Button>
        </div>
      ) : statementQuery.data === undefined ? null : (
        <article className="perforated-sheet">
          <header
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '2px solid var(--ink)',
              paddingBottom: '0.75rem',
              marginBottom: '1.25rem',
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>
                {groupQuery.data?.name ?? 'House'} — <span className="mono-num">{month}</span>
              </h2>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
                {COPY.statement.entryCountLabel}:
              </span>
              <Tally count={statementQuery.data.entryCount} />
            </div>
          </header>

          {statementQuery.data.entryCount === 0 ? (
            <p>{COPY.statement.empty}</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <section>
                <h3 style={{ marginTop: 0, fontFamily: 'var(--font-display)' }}>
                  {COPY.statement.byCategoryTitle}
                </h3>
                <svg
                  width="100%"
                  height={statementQuery.data.byCategory.length * 36 + 8}
                  viewBox={`0 0 600 ${String(statementQuery.data.byCategory.length * 36 + 8)}`}
                  role="img"
                  aria-label="Category totals bar chart"
                >
                  {statementQuery.data.byCategory.map((row, idx) => {
                    const y = idx * 36 + 6;
                    const barWidth = Math.max(
                      6,
                      Math.round((row.totalPaise / maxCategoryPaise) * 320),
                    );
                    return (
                      <g key={row.category}>
                        <text
                          x="0"
                          y={y + 16}
                          fill="var(--ink)"
                          style={{ fontFamily: 'var(--font-ui)', fontSize: '13px', fontWeight: 600 }}
                        >
                          {COPY.categories[row.category]}
                        </text>
                        <rect
                          x="130"
                          y={y + 3}
                          width={barWidth}
                          height="18"
                          fill={idx % 2 === 0 ? 'var(--cobalt)' : 'var(--sindoor)'}
                          stroke="var(--ink)"
                          strokeWidth="1"
                        />
                        <text
                          x="465"
                          y={y + 16}
                          fill="var(--ink)"
                          style={{ fontFamily: 'var(--font-mono)', fontSize: '13px' }}
                        >
                          {formatPaiseToRupees(row.totalPaise)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </section>

              <section>
                <h3 style={{ marginTop: 0, fontFamily: 'var(--font-display)' }}>
                  {COPY.statement.byMemberTitle}
                </h3>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--ink)', textAlign: 'left' }}>
                        <th style={{ padding: '0.45rem 0.25rem' }}>Member</th>
                        <th style={{ padding: '0.45rem 0.25rem', textAlign: 'right' }}>Paid</th>
                        <th style={{ padding: '0.45rem 0.25rem', textAlign: 'right' }}>Share</th>
                        <th style={{ padding: '0.45rem 0.25rem', textAlign: 'right' }}>Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {statementQuery.data.byMember.map((row) => (
                        <tr key={row.userId} style={{ borderBottom: '1px solid var(--rule)' }}>
                          <td style={{ padding: '0.45rem 0.25rem', fontWeight: 600 }}>
                            {memberMap.get(row.userId) ?? row.userId}
                          </td>
                          <td className="mono-num" style={{ padding: '0.45rem 0.25rem', textAlign: 'right' }}>
                            {formatPaiseToRupees(row.paidPaise)}
                          </td>
                          <td className="mono-num" style={{ padding: '0.45rem 0.25rem', textAlign: 'right' }}>
                            {formatPaiseToRupees(row.owedPaise)}
                          </td>
                          <td
                            className="mono-num"
                            style={{
                              padding: '0.45rem 0.25rem',
                              textAlign: 'right',
                              fontWeight: 700,
                              color:
                                row.netPaise > 0
                                  ? 'var(--cobalt)'
                                  : row.netPaise < 0
                                    ? 'var(--sindoor)'
                                    : 'var(--ink)',
                            }}
                          >
                            {formatPaiseToRupees(row.netPaise, { showSign: true })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section>
                <h3 style={{ marginTop: 0, fontFamily: 'var(--font-display)' }}>
                  {COPY.statement.byDayTitle}
                </h3>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {statementQuery.data.byDay.map((day) => (
                    <li
                      key={day.date}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '0.35rem 0',
                        borderBottom: '1px solid var(--rule)',
                      }}
                    >
                      <span className="mono-num">
                        {day.date} ({day.count})
                      </span>
                      <span className="mono-num" style={{ fontWeight: 600 }}>
                        {formatPaiseToRupees(day.totalPaise)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </article>
      )}
    </KhataLayout>
  );
}
