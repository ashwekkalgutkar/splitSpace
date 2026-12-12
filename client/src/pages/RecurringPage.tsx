import {
  EXPENSE_CATEGORIES,
  formatPaiseToRupees,
  getNextDuePeriod,
  parseRupeesToPaise,
  todayInKolkata,
  type ExpenseCategory,
  type RecurrenceCadence,
} from '@splitspace/shared';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';

import { formatApiErrorMessage } from '../api/client';
import {
  useCreateRecurringMutation,
  useCurrentUser,
  useDeleteRecurringMutation,
  useGroupQuery,
  useMaterializeRecurringMutation,
  useRecurringQuery,
  useUpdateRecurringMutation,
} from '../api/hooks';
import { KhataLayout } from '../components/KhataLayout';
import {
  Button,
  Input,
  Select,
  Skeleton,
  useToast,
} from '../components/primitives';
import { COPY } from '../copy';

export function RecurringPage() {
  const { groupId = '' } = useParams<{ groupId: string }>();
  const { pushToast } = useToast();

  const meQuery = useCurrentUser();
  const groupQuery = useGroupQuery(groupId);
  const recurringQuery = useRecurringQuery(groupId);
  const createMutation = useCreateRecurringMutation(groupId);
  const updateMutation = useUpdateRecurringMutation(groupId);
  const deleteMutation = useDeleteRecurringMutation(groupId);
  const materializeMutation = useMaterializeRecurringMutation(groupId);

  const members = groupQuery.data?.members ?? [];
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.userId, m.name])),
    [members],
  );

  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [payerId, setPayerId] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('internet');
  const [cadence, setCadence] = useState<RecurrenceCadence>('monthly');
  const [dayOfMonth, setDayOfMonth] = useState('1');
  const [startDate, setStartDate] = useState(() => todayInKolkata());
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (payerId === '' && members.length > 0) {
      setPayerId(
        members.find((m) => m.userId === meQuery.data?.id)?.userId ?? members[0]?.userId ?? '',
      );
    }
  }, [members, meQuery.data?.id, payerId]);

  const today = useMemo(() => todayInKolkata(), []);

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    let amountPaise: number;
    try {
      amountPaise = parseRupeesToPaise(amountInput);
      if (amountPaise < 1) {
        setFormError('Amount must be positive');
        return;
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid amount');
      return;
    }

    const parsedDay = Number.parseInt(dayOfMonth, 10);
    if (cadence === 'monthly' && (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31)) {
      setFormError('Day of month must be between 1 and 31');
      return;
    }

    createMutation.mutate(
      {
        payerId,
        amountPaise,
        description: description.trim(),
        category,
        split: { mode: 'equal', participantIds: members.map((m) => m.userId) },
        cadence,
        ...(cadence === 'monthly' ? { dayOfMonth: parsedDay } : {}),
        startDate,
        isActive: true,
      },
      {
        onSuccess: () => {
          setDescription('');
          setAmountInput('');
          pushToast({ title: 'Recurring bill scheduled' });
        },
        onError: (err) => { setFormError(formatApiErrorMessage(err)); },
      },
    );
  }

  return (
    <KhataLayout houseName={groupQuery.data?.name} inviteCode={groupQuery.data?.inviteCode}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <h1 className="riso-heading" data-text={COPY.recurring.title} style={{ fontSize: '2rem' }}>
          {COPY.recurring.title}
        </h1>
        <Button
          variant="cobalt"
          disabled={materializeMutation.isPending}
          onClick={() => { materializeMutation.mutate(undefined, {
              onSuccess: (res) => { pushToast({
                  title:
                    res.materializedCount === 0
                      ? 'All bills already caught up'
                      : `Recorded ${String(res.materializedCount)} due bills`,
                }); },
              onError: (err) => { pushToast({
                  title: 'Materialization failed',
                  description: formatApiErrorMessage(err),
                  tone: 'error',
                }); },
            }); }
          }
        >
          {COPY.recurring.materializeCta}
        </Button>
      </div>

      <p className="halftone-panel" style={{ marginTop: '1rem', fontSize: '0.9rem' }}>
        {COPY.recurring.monthEndNote}
      </p>

      <section className="ruled-ledger" style={{ marginTop: '1.25rem', padding: '1rem 1rem 1.25rem 3.25rem' }}>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: '640px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
            <Input
              label="Bill description"
              value={description}
              onChange={(e) => { setDescription(e.target.value); }}
              placeholder="Broadband, maid, water..."
              required
            />
            <Input
              label="Amount (₹)"
              value={amountInput}
              onChange={(e) => { setAmountInput(e.target.value); }}
              mono
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
            <Select
              label="Payer"
              value={payerId}
              onValueChange={setPayerId}
              options={members.map((m) => ({ value: m.userId, label: m.name }))}
            />
            <Select
              label="Category"
              value={category}
              onValueChange={(v) => { setCategory(v as ExpenseCategory); }}
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: COPY.categories[c] }))}
            />
            <Select
              label="Cadence"
              value={cadence}
              onValueChange={(v) => { setCadence(v as RecurrenceCadence); }}
              options={[
                { value: 'monthly', label: 'Monthly' },
                { value: 'weekly', label: 'Weekly' },
              ]}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
            {cadence === 'monthly' ? (
              <Input
                label="Day of month (1-31)"
                type="number"
                min={1}
                max={31}
                value={dayOfMonth}
                onChange={(e) => { setDayOfMonth(e.target.value); }}
                mono
                required
              />
            ) : null}
            <Input
              label="Start date"
              type="date"
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); }}
              mono
              required
            />
          </div>

          {formError !== null ? (
            <p className="khata-error-text" role="alert">
              {formError}
            </p>
          ) : null}
          <div>
            <Button type="submit" variant="primary" disabled={createMutation.isPending}>
              {COPY.recurring.createCta}
            </Button>
          </div>
        </form>
      </section>

      <section style={{ marginTop: '1.5rem' }}>
        {recurringQuery.isLoading ? (
          <Skeleton rows={3} />
        ) : (recurringQuery.data ?? []).length === 0 ? (
          <div className="halftone-panel">{COPY.recurring.empty}</div>
        ) : (
          <ul className="ruled-ledger" style={{ listStyle: 'none', margin: 0, paddingRight: 0 }}>
            {(recurringQuery.data ?? []).map((bill) => {
              const nextDue = getNextDuePeriod({
                cadence: bill.cadence,
                startDate: bill.startDate,
                dayOfMonth: bill.dayOfMonth,
                afterDate: today,
              });
              return (
                <li
                  key={bill.id}
                  style={{
                    minHeight: '48px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    padding: '0.6rem 0',
                    borderBottom: '1px solid var(--rule)',
                    opacity: bill.isActive ? 1 : 0.65,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>{bill.description}</div>
                    <div style={{ fontSize: '0.825rem', color: 'var(--ink-muted)' }}>
                      {memberMap.get(bill.payerId) ?? 'Member'} pays · {bill.cadence}
                      {bill.dayOfMonth !== undefined ? ` (day ${String(bill.dayOfMonth)})` : ''} ·{' '}
                      {COPY.recurring.nextDueLabel}: <span className="mono-num">{nextDue}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="mono-num" style={{ fontWeight: 700 }}>
                      {formatPaiseToRupees(bill.amountPaise)}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => { updateMutation.mutate({
                          billId: bill.id,
                          input: { isActive: !bill.isActive },
                        }); }
                      }
                    >
                      {bill.isActive ? COPY.recurring.pauseCta : COPY.recurring.resumeCta}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => { deleteMutation.mutate(bill.id); }}
                    >
                      {COPY.recurring.deleteCta}
                    </Button>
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
