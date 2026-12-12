import {
  BASIS_POINTS_TOTAL,
  EXPENSE_CATEGORIES,
  allocateSplit,
  formatPaiseToRupees,
  parseRupeesToPaise,
  todayInKolkata,
  type ExpenseCategory,
  type SplitDefinition,
  type SplitMode,
} from '@splitspace/shared';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import {
  formatApiErrorMessage,
  generateIdempotencyKey,
} from '../api/client';
import {
  useCreateExpenseMutation,
  useCurrentUser,
  useExpensesInfiniteQuery,
  useGroupQuery,
  useReplaceExpenseMutation,
} from '../api/hooks';
import { KhataLayout } from '../components/KhataLayout';
import {
  Avatar,
  Button,
  Input,
  Select,
  Skeleton,
  useToast,
} from '../components/primitives';
import { COPY } from '../copy';

export function AddEntryPage() {
  const { groupId = '' } = useParams<{ groupId: string }>();
  const [searchParams] = useSearchParams();
  const replaceId = searchParams.get('replaceId');
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const meQuery = useCurrentUser();
  const groupQuery = useGroupQuery(groupId);
  const existingExpenses = useExpensesInfiniteQuery(groupId, { includeVoided: false });

  const createExpense = useCreateExpenseMutation(groupId);
  const replaceExpense = useReplaceExpenseMutation(groupId);

  const members = groupQuery.data?.members ?? [];
  const orderedMemberIds = useMemo(() => members.map((m) => m.userId), [members]);

  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('groceries');
  const [payerId, setPayerId] = useState('');
  const [date, setDate] = useState(() => todayInKolkata());
  const [receiptNote, setReceiptNote] = useState('');
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exactValues, setExactValues] = useState<Record<string, string>>({});
  const [percentValues, setPercentValues] = useState<Record<string, string>>({});
  const [shareWeights, setShareWeights] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generateIdempotencyKey());

  useEffect(() => {
    if (members.length === 0) return;
    if (payerId === '') {
      const defaultPayer =
        members.find((m) => m.userId === meQuery.data?.id)?.userId ?? members[0]?.userId ?? '';
      setPayerId(defaultPayer);
    }
    if (selectedIds.length === 0) {
      setSelectedIds(members.map((m) => m.userId));
    }
  }, [members, meQuery.data?.id, payerId, selectedIds.length]);

  useEffect(() => {
    if (replaceId === null) return;
    const match = existingExpenses.data?.pages
      .flatMap((p) => p.data)
      .find((entry) => entry.id === replaceId);
    if (match === undefined) return;
    setAmountInput(formatPaiseToRupees(match.amountPaise, { showSymbol: false }).replaceAll(',', ''));
    setDescription(match.description);
    setCategory(match.category);
    setPayerId(match.payerId);
    setDate(match.date);
    setReceiptNote(match.receiptNote ?? '');
    setSplitMode(match.split.mode);
  }, [existingExpenses.data?.pages, replaceId]);

  const parsedAmount = useMemo(() => {
    if (amountInput.trim() === '') {
      return { ok: false as const, message: 'Enter an amount in rupees' };
    }
    try {
      const paise = parseRupeesToPaise(amountInput);
      if (paise < 1) {
        return { ok: false as const, message: 'Amount must be at least ₹0.01' };
      }
      return { ok: true as const, paise };
    } catch (err) {
      return {
        ok: false as const,
        message: err instanceof Error ? err.message : 'Invalid rupee amount',
      };
    }
  }, [amountInput]);

  const splitBuild = useMemo(():
    | { readonly ok: true; readonly split: SplitDefinition }
    | { readonly ok: false; readonly message: string } => {
    if (members.length === 0) {
      return { ok: false, message: 'Loading house members...' };
    }
    switch (splitMode) {
      case 'equal': {
        if (selectedIds.length === 0) {
          return { ok: false, message: 'Select at least one house member' };
        }
        return {
          ok: true,
          split: { mode: 'equal', participantIds: selectedIds },
        };
      }
      case 'exact': {
        try {
          const shares = members.map((m) => {
            const raw = exactValues[m.userId] ?? '0';
            return {
              userId: m.userId,
              amountPaise: raw.trim() === '' ? 0 : parseRupeesToPaise(raw),
            };
          });
          return { ok: true, split: { mode: 'exact', shares } };
        } catch (err) {
          return {
            ok: false,
            message: err instanceof Error ? err.message : 'Invalid exact amount',
          };
        }
      }
      case 'percent': {
        const shares = members.map((m) => {
          const raw = Number(percentValues[m.userId] ?? '0');
          const bps = Number.isFinite(raw) ? Math.round(raw * 100) : -1;
          return { userId: m.userId, basisPoints: bps };
        });
        const totalBps = shares.reduce((acc, s) => acc + s.basisPoints, 0);
        if (shares.some((s) => s.basisPoints < 0) || totalBps !== BASIS_POINTS_TOTAL) {
          return {
            ok: false,
            message: `Percentages must sum to 100.00% (currently ${(totalBps / 100).toFixed(2)}%)`,
          };
        }
        return { ok: true, split: { mode: 'percent', shares } };
      }
      case 'shares': {
        const shares = members
          .map((m) => ({
            userId: m.userId,
            weight: Number.parseInt(shareWeights[m.userId] ?? '1', 10),
          }))
          .filter((s) => Number.isInteger(s.weight) && s.weight > 0);
        if (shares.length === 0) {
          return { ok: false, message: 'At least one member needs a positive weight' };
        }
        return { ok: true, split: { mode: 'shares', shares } };
      }
    }
  }, [exactValues, members, percentValues, selectedIds, shareWeights, splitMode]);

  const preview = useMemo(() => {
    if (!parsedAmount.ok) {
      return { ok: false as const, message: parsedAmount.message };
    }
    if (!splitBuild.ok) {
      return { ok: false as const, message: splitBuild.message };
    }
    try {
      const shares = allocateSplit(parsedAmount.paise, splitBuild.split, orderedMemberIds);
      return { ok: true as const, shares, split: splitBuild.split, totalPaise: parsedAmount.paise };
    } catch (err) {
      return {
        ok: false as const,
        message: err instanceof Error ? err.message : 'Split does not reconcile',
      };
    }
  }, [orderedMemberIds, parsedAmount, splitBuild]);

  function toggleParticipant(userId: string) {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    if (!preview.ok) {
      setSubmitError(preview.message);
      return;
    }
    if (description.trim().length === 0) {
      setSubmitError('Description is required');
      return;
    }
    if (payerId === '') {
      setSubmitError('Choose who paid');
      return;
    }

    const basePayload = {
      payerId,
      amountPaise: preview.totalPaise,
      description: description.trim(),
      category,
      date,
      split: preview.split,
      ...(receiptNote.trim().length > 0 ? { receiptNote: receiptNote.trim() } : {}),
    };

    if (replaceId !== null) {
      replaceExpense.mutate(
        {
          expenseId: replaceId,
          input: { ...basePayload, reason: 'Corrected entry' },
          idempotencyKey,
        },
        {
          onSuccess: () => {
            pushToast({ title: 'Entry replaced in khata' });
            void navigate(`/houses/${groupId}`);
          },
          onError: (err) => {
            setIdempotencyKey(generateIdempotencyKey());
            setSubmitError(formatApiErrorMessage(err));
          },
        },
      );
      return;
    }

    createExpense.mutate(
      { input: basePayload, idempotencyKey },
      {
        onSuccess: () => {
          pushToast({ title: 'Entry recorded in khata' });
          void navigate(`/houses/${groupId}`);
        },
        onError: (err) => {
          setIdempotencyKey(generateIdempotencyKey());
          setSubmitError(formatApiErrorMessage(err));
        },
      },
    );
  }

  const isPending = createExpense.isPending || replaceExpense.isPending;

  return (
    <KhataLayout houseName={groupQuery.data?.name} inviteCode={groupQuery.data?.inviteCode}>
      <h1 className="riso-heading" data-text={COPY.addEntry.title} style={{ fontSize: '2rem' }}>
        {replaceId !== null ? COPY.khata.replaceAction : COPY.addEntry.title}
      </h1>

      {groupQuery.isLoading ? (
        <div className="ruled-ledger" style={{ marginTop: '1rem', padding: '1rem 0 1rem 3.25rem' }}>
          <Skeleton rows={5} />
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          style={{
            marginTop: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1.25rem',
            maxWidth: '680px',
          }}
        >
          <div className="halftone-panel">
            <Input
              label={COPY.addEntry.amountLabel}
              value={amountInput}
              onChange={(e) => { setAmountInput(e.target.value); }}
              placeholder="100.00"
              mono
              inputMode="decimal"
              required
              style={{ fontSize: '1.75rem', fontWeight: 700 }}
            />
          </div>

          <Input
            label={COPY.addEntry.descriptionLabel}
            value={description}
            onChange={(e) => { setDescription(e.target.value); }}
            placeholder="Groceries, electricity, rent..."
            required
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '1rem',
            }}
          >
            <Select
              label={COPY.addEntry.payerLabel}
              value={payerId}
              onValueChange={setPayerId}
              options={members.map((m) => ({ value: m.userId, label: m.name }))}
            />
            <Select
              label={COPY.addEntry.categoryLabel}
              value={category}
              onValueChange={(val) => { setCategory(val as ExpenseCategory); }}
              options={EXPENSE_CATEGORIES.map((c) => ({
                value: c,
                label: COPY.categories[c],
              }))}
            />
            <Input
              label={COPY.addEntry.dateLabel}
              type="date"
              value={date}
              onChange={(e) => { setDate(e.target.value); }}
              mono
              required
            />
          </div>

          <Input
            label={COPY.addEntry.receiptNoteLabel}
            value={receiptNote}
            onChange={(e) => { setReceiptNote(e.target.value); }}
          />

          <fieldset style={{ border: '1.5px solid var(--ink)', padding: '1rem', borderRadius: '2px' }}>
            <legend style={{ fontWeight: 700, padding: '0 0.4rem' }}>
              {COPY.addEntry.splitModeLabel}
            </legend>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
              {(['equal', 'exact', 'percent', 'shares'] as const).map((m) => (
                <Button
                  key={m}
                  type="button"
                  size="sm"
                  variant={splitMode === m ? 'cobalt' : 'secondary'}
                  onClick={() => { setSplitMode(m); }}
                >
                  {COPY.addEntry.modeLabels[m]}
                </Button>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {members.map((member) => (
                <div
                  key={member.userId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    borderBottom: '1px solid var(--rule)',
                    paddingBottom: '0.4rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Avatar name={member.name} size={22} />
                    <span>{member.name}</span>
                  </div>

                  {splitMode === 'equal' ? (
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(member.userId)}
                        onChange={() => { toggleParticipant(member.userId); }}
                      />
                      <span style={{ fontSize: '0.85rem' }}>Included</span>
                    </label>
                  ) : splitMode === 'exact' ? (
                    <input
                      aria-label={`Exact rupees for ${member.name}`}
                      className="khata-input khata-input--mono"
                      style={{ width: '120px', textAlign: 'right' }}
                      value={exactValues[member.userId] ?? ''}
                      onChange={(e) => { setExactValues((prev) => ({ ...prev, [member.userId]: e.target.value })); }
                      }
                      placeholder="0.00"
                    />
                  ) : splitMode === 'percent' ? (
                    <input
                      aria-label={`Percent for ${member.name}`}
                      className="khata-input khata-input--mono"
                      style={{ width: '100px', textAlign: 'right' }}
                      value={percentValues[member.userId] ?? ''}
                      onChange={(e) => { setPercentValues((prev) => ({ ...prev, [member.userId]: e.target.value })); }
                      }
                      placeholder="25.00"
                    />
                  ) : (
                    <input
                      aria-label={`Share weight for ${member.name}`}
                      type="number"
                      min="0"
                      step="1"
                      className="khata-input khata-input--mono"
                      style={{ width: '90px', textAlign: 'right' }}
                      value={shareWeights[member.userId] ?? '1'}
                      onChange={(e) => { setShareWeights((prev) => ({ ...prev, [member.userId]: e.target.value })); }
                      }
                    />
                  )}
                </div>
              ))}
            </div>
          </fieldset>

          <section className="ruled-ledger" style={{ padding: '0.9rem 1rem 0.9rem 3.25rem' }}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1rem', fontFamily: 'var(--font-display)' }}>
              {COPY.addEntry.previewTitle}
            </h2>
            {!preview.ok ? (
              <p className="khata-error-text" role="status">
                {preview.message}
              </p>
            ) : (
              <>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {preview.shares.map((s) => {
                    const memberName =
                      members.find((m) => m.userId === s.userId)?.name ?? s.userId;
                    return (
                      <li
                        key={s.userId}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          padding: '0.2rem 0',
                        }}
                      >
                        <span>{memberName}</span>
                        <span className="mono-num" style={{ fontWeight: 700 }}>
                          {formatPaiseToRupees(s.amountPaise)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <p style={{ fontSize: '0.8125rem', color: 'var(--ink-muted)', marginBottom: 0 }}>
                  <strong>{COPY.addEntry.remainderRulePrefix}</strong>{' '}
                  {COPY.addEntry.remainderRuleExplanation}
                </p>
              </>
            )}
          </section>

          {submitError !== null ? (
            <p className="khata-error-text" role="alert">
              {submitError}
            </p>
          ) : null}

          <div>
            <Button type="submit" variant="primary" disabled={isPending || !preview.ok}>
              {isPending ? COPY.addEntry.submittingCta : COPY.addEntry.submitCta}
            </Button>
          </div>
        </form>
      )}
    </KhataLayout>
  );
}
