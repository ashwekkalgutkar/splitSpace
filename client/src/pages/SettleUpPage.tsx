import {
  formatPaiseToRupees,
  parseRupeesToPaise,
  todayInKolkata,
} from '@splitspace/shared';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';

import { formatApiErrorMessage, generateIdempotencyKey } from '../api/client';
import {
  useBalancesQuery,
  useCreateSettlementMutation,
  useCurrentUser,
  useGroupQuery,
  useSettlementsQuery,
  useVoidSettlementMutation,
} from '../api/hooks';
import { KhataLayout } from '../components/KhataLayout';
import {
  Avatar,
  Button,
  Input,
  Select,
  Skeleton,
  Stamp,
  useToast,
} from '../components/primitives';
import { COPY } from '../copy';

export function SettleUpPage() {
  const { groupId = '' } = useParams<{ groupId: string }>();
  const { pushToast } = useToast();

  const meQuery = useCurrentUser();
  const groupQuery = useGroupQuery(groupId);
  const balancesQuery = useBalancesQuery(groupId);
  const settlementsQuery = useSettlementsQuery(groupId);
  const createSettlement = useCreateSettlementMutation(groupId);
  const voidSettlement = useVoidSettlementMutation(groupId);

  const members = groupQuery.data?.members ?? [];
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.userId, m.name])),
    [members],
  );

  const [fromUserId, setFromUserId] = useState('');
  const [toUserId, setToUserId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(() => todayInKolkata());
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [paidStampSeed, setPaidStampSeed] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generateIdempotencyKey());

  useEffect(() => {
    if (members.length >= 2 && fromUserId === '' && toUserId === '') {
      const firstSuggested = balancesQuery.data?.simplifiedTransfers[0];
      if (firstSuggested !== undefined) {
        setFromUserId(firstSuggested.fromUserId);
        setToUserId(firstSuggested.toUserId);
        setAmountInput(
          formatPaiseToRupees(firstSuggested.amountPaise, { showSymbol: false }).replaceAll(',', ''),
        );
      } else {
        setFromUserId(members[0]?.userId ?? '');
        setToUserId(members[1]?.userId ?? '');
      }
    }
  }, [balancesQuery.data?.simplifiedTransfers, fromUserId, members, toUserId]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (fromUserId === toUserId) {
      setFormError('From and To members must be different');
      return;
    }
    let amountPaise: number;
    try {
      amountPaise = parseRupeesToPaise(amountInput);
      if (amountPaise < 1) {
        setFormError('Amount must be at least ₹0.01');
        return;
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid rupee amount');
      return;
    }

    createSettlement.mutate(
      {
        input: {
          fromUserId,
          toUserId,
          amountPaise,
          date,
          ...(note.trim().length > 0 ? { note: note.trim() } : {}),
        },
        idempotencyKey,
      },
      {
        onSuccess: (created) => {
          setPaidStampSeed(created.id);
          setIdempotencyKey(generateIdempotencyKey());
          setNote('');
          pushToast({ title: 'Settlement stamped PAID' });
        },
        onError: (err) => {
          setIdempotencyKey(generateIdempotencyKey());
          setFormError(formatApiErrorMessage(err));
        },
      },
    );
  }

  const myRole = members.find((m) => m.userId === meQuery.data?.id)?.role ?? 'member';

  return (
    <KhataLayout houseName={groupQuery.data?.name} inviteCode={groupQuery.data?.inviteCode}>
      <h1 className="riso-heading" data-text={COPY.settle.title} style={{ fontSize: '2rem' }}>
        {COPY.settle.title}
      </h1>

      <section className="halftone-panel" style={{ marginTop: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>
            {COPY.settle.suggestedTitle}
          </h2>
          {paidStampSeed !== null ? (
            <Stamp label={COPY.stamps.paid} seedId={paidStampSeed} tone="cobalt" animate />
          ) : null}
        </div>
        <p style={{ fontSize: '0.875rem', color: 'var(--ink-muted)', marginTop: '0.35rem' }}>
          {COPY.settle.simplificationNote}
        </p>

        {balancesQuery.isLoading ? (
          <Skeleton rows={2} />
        ) : (balancesQuery.data?.simplifiedTransfers ?? []).length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <Stamp label={COPY.stamps.barabar} seedId={groupId} tone="cobalt" />
            <p style={{ margin: 0 }}>{COPY.settle.nothingToSettle}</p>
          </div>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {(balancesQuery.data?.simplifiedTransfers ?? []).map((t) => (
              <li
                key={`${t.fromUserId}-${t.toUserId}`}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  borderBottom: '1px solid var(--rule)',
                  paddingBottom: '0.45rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span>{memberMap.get(t.fromUserId) ?? t.fromUserId}</span>
                  <span aria-hidden="true">→</span>
                  <span>{memberMap.get(t.toUserId) ?? t.toUserId}</span>
                  <span className="mono-num" style={{ fontWeight: 700, color: 'var(--sindoor)' }}>
                    {formatPaiseToRupees(t.amountPaise)}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setFromUserId(t.fromUserId);
                    setToUserId(t.toUserId);
                    setAmountInput(
                      formatPaiseToRupees(t.amountPaise, { showSymbol: false }).replaceAll(',', ''),
                    );
                  }}
                >
                  Use transfer
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="ruled-ledger" style={{ marginTop: '1.5rem', padding: '1rem 1rem 1.25rem 3.25rem' }}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: '520px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
            <Select
              label={COPY.settle.fromLabel}
              value={fromUserId}
              onValueChange={setFromUserId}
              options={members.map((m) => ({ value: m.userId, label: m.name }))}
            />
            <Select
              label={COPY.settle.toLabel}
              value={toUserId}
              onValueChange={setToUserId}
              options={members.map((m) => ({ value: m.userId, label: m.name }))}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem' }}>
            <Input
              label={COPY.settle.amountLabel}
              value={amountInput}
              onChange={(e) => { setAmountInput(e.target.value); }}
              mono
              required
            />
            <Input
              label={COPY.settle.dateLabel}
              type="date"
              value={date}
              onChange={(e) => { setDate(e.target.value); }}
              mono
              required
            />
          </div>
          <Input
            label={COPY.settle.noteLabel}
            value={note}
            onChange={(e) => { setNote(e.target.value); }}
          />
          {formError !== null ? (
            <p className="khata-error-text" role="alert">
              {formError}
            </p>
          ) : null}
          <div>
            <Button type="submit" variant="primary" disabled={createSettlement.isPending}>
              {COPY.settle.submitCta}
            </Button>
          </div>
        </form>
      </section>

      <section style={{ marginTop: '1.5rem' }}>
        <h2 style={{ fontFamily: 'var(--font-display)' }}>{COPY.settle.recentTitle}</h2>
        {settlementsQuery.isLoading ? (
          <Skeleton rows={3} />
        ) : (settlementsQuery.data ?? []).length === 0 ? (
          <p style={{ color: 'var(--ink-muted)' }}>No settlements recorded yet.</p>
        ) : (
          <ul className="ruled-ledger" style={{ listStyle: 'none', margin: 0, paddingRight: 0 }}>
            {(settlementsQuery.data ?? []).map((s) => {
              const fromName = memberMap.get(s.fromUserId) ?? s.fromUserId;
              const toName = memberMap.get(s.toUserId) ?? s.toUserId;
              const canVoid =
                !s.isVoided && (myRole === 'owner' || meQuery.data?.id === s.createdBy);
              return (
                <li
                  key={s.id}
                  style={{
                    minHeight: '48px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    padding: '0.55rem 0',
                    borderBottom: '1px solid var(--rule)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Avatar name={fromName} size={22} />
                    <span style={{ textDecoration: s.isVoided ? 'line-through' : 'none' }}>
                      {fromName} → {toName}
                    </span>
                    <span className="mono-num" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                      {s.date}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    {s.isVoided ? (
                      <Stamp label={COPY.stamps.void} seedId={s.id} tone="sindoor" />
                    ) : (
                      <Stamp label={COPY.stamps.paid} seedId={s.id} tone="cobalt" />
                    )}
                    <span className="mono-num" style={{ fontWeight: 700 }}>
                      {formatPaiseToRupees(s.amountPaise)}
                    </span>
                    {canVoid ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => { voidSettlement.mutate(
                            {
                              settlementId: s.id,
                              input: { reason: 'Voided from settle view' },
                              idempotencyKey: generateIdempotencyKey(),
                            },
                            {
                              onSuccess: () => { pushToast({ title: 'Settlement voided' }); },
                              onError: (err) => { pushToast({
                                  title: 'Could not void settlement',
                                  description: formatApiErrorMessage(err),
                                  tone: 'error',
                                }); },
                            },
                          ); }
                        }
                      >
                        {COPY.settle.voidSettlementCta}
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </KhataLayout>
  );
}
