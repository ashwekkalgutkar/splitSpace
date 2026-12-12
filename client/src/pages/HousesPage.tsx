import { createGroupInputSchema, joinGroupInputSchema } from '@splitspace/shared';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { formatApiErrorMessage } from '../api/client';
import { useCreateGroupMutation, useGroupsQuery, useJoinGroupMutation } from '../api/hooks';
import { KhataLayout } from '../components/KhataLayout';
import { Button, Dialog, Input, Skeleton, Tally, useToast } from '../components/primitives';
import { COPY } from '../copy';

export function HousesPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const groupsQuery = useGroupsQuery();
  const createGroup = useCreateGroupMutation();
  const joinGroup = useJoinGroupMutation();

  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [houseName, setHouseName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [dialogError, setDialogError] = useState<string | null>(null);

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    setDialogError(null);
    const parsed = createGroupInputSchema.safeParse({ name: houseName });
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? 'Invalid house name');
      return;
    }
    createGroup.mutate(parsed.data, {
      onSuccess: (created) => {
        setCreateOpen(false);
        setHouseName('');
        pushToast({ title: `Opened ${created.name}` });
        void navigate(`/houses/${created.id}`);
      },
      onError: (err) => { setDialogError(formatApiErrorMessage(err)); },
    });
  }

  function handleJoin(e: FormEvent) {
    e.preventDefault();
    setDialogError(null);
    const parsed = joinGroupInputSchema.safeParse({ inviteCode });
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? 'Invalid invite code');
      return;
    }
    joinGroup.mutate(parsed.data, {
      onSuccess: (joined) => {
        setJoinOpen(false);
        setInviteCode('');
        pushToast({ title: `Joined ${joined.name}` });
        void navigate(`/houses/${joined.id}`);
      },
      onError: (err) => { setDialogError(formatApiErrorMessage(err)); },
    });
  }

  return (
    <KhataLayout>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          marginBottom: '1.25rem',
        }}
      >
        <h1 className="riso-heading" data-text={COPY.houses.title} style={{ fontSize: '2rem' }}>
          {COPY.houses.title}
        </h1>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Dialog
            open={createOpen}
            onOpenChange={(open) => {
              setDialogError(null);
              setCreateOpen(open);
            }}
            title={COPY.houses.newHouseTitle}
            trigger={<Button variant="primary">{COPY.houses.newHouseCta}</Button>}
          >
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <Input
                label={COPY.houses.newHouseNameLabel}
                value={houseName}
                onChange={(e) => { setHouseName(e.target.value); }}
                required
              />
              {dialogError !== null ? (
                <p className="khata-error-text" role="alert">
                  {dialogError}
                </p>
              ) : null}
              <Button type="submit" variant="primary" disabled={createGroup.isPending}>
                {COPY.houses.newHouseCta}
              </Button>
            </form>
          </Dialog>

          <Dialog
            open={joinOpen}
            onOpenChange={(open) => {
              setDialogError(null);
              setJoinOpen(open);
            }}
            title={COPY.houses.joinHouseTitle}
            trigger={<Button variant="secondary">{COPY.houses.joinCodeCta}</Button>}
          >
            <form onSubmit={handleJoin} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <Input
                label={COPY.houses.inviteCodeLabel}
                value={inviteCode}
                onChange={(e) => { setInviteCode(e.target.value.toUpperCase()); }}
                mono
                required
              />
              {dialogError !== null ? (
                <p className="khata-error-text" role="alert">
                  {dialogError}
                </p>
              ) : null}
              <Button type="submit" variant="cobalt" disabled={joinGroup.isPending}>
                {COPY.houses.joinCodeCta}
              </Button>
            </form>
          </Dialog>
        </div>
      </div>

      {groupsQuery.isLoading ? (
        <div className="ruled-ledger" style={{ padding: '1rem 0 1rem 3.25rem' }}>
          <Skeleton rows={4} />
        </div>
      ) : groupsQuery.isError ? (
        <div className="halftone-panel" role="alert">
          <p>{formatApiErrorMessage(groupsQuery.error)}</p>
          <Button onClick={() => void groupsQuery.refetch()}>{COPY.errors.retryCta}</Button>
        </div>
      ) : (groupsQuery.data ?? []).length === 0 ? (
        <div className="halftone-panel">
          <p style={{ margin: 0 }}>{COPY.houses.empty}</p>
        </div>
      ) : (
        <ul
          className="ruled-ledger"
          style={{ listStyle: 'none', margin: 0, paddingTop: 0, paddingBottom: 0, paddingRight: 0 }}
        >
          {(groupsQuery.data ?? []).map((grp, idx) => (
            <li
              key={grp.id}
              className="row-reveal"
              style={{
                animationDelay: `${String(Math.min(idx, 12) * 40)}ms`,
                minHeight: '48px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                padding: '0.6rem 0.5rem 0.6rem 0',
                borderBottom: '1px solid var(--rule)',
              }}
            >
              <div>
                <Link
                  to={`/houses/${grp.id}`}
                  style={{ fontWeight: 700, fontSize: '1.05rem', textDecoration: 'none' }}
                >
                  {grp.name}
                </Link>
                <span
                  className="mono-num"
                  style={{ marginLeft: '0.75rem', fontSize: '0.8rem', color: 'var(--cobalt)' }}
                >
                  {grp.inviteCode}
                </span>
                <span
                  style={{
                    marginLeft: '0.5rem',
                    fontSize: '0.75rem',
                    textTransform: 'uppercase',
                    color: 'var(--ink-muted)',
                  }}
                >
                  {grp.role}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <Tally count={grp.memberCount} label={`${String(grp.memberCount)} ${COPY.houses.memberSuffix}`} />
                <Link to={`/houses/${grp.id}`} className="khata-btn khata-btn--secondary khata-btn--sm">
                  Open
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </KhataLayout>
  );
}
