import { useEffect, type ReactNode } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';

import { useCurrentUser, useLogoutMutation } from '../api/hooks';
import { COPY } from '../copy';
import { CommandPalette } from './CommandPalette';
import { Avatar, Button, Kbd } from './primitives';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

export function KhataLayout({
  houseName,
  inviteCode,
  children,
}: {
  readonly houseName?: string | undefined;
  readonly inviteCode?: string | undefined;
  readonly children: ReactNode;
}) {
  const { groupId } = useParams<{ groupId: string }>();
  const navigate = useNavigate();
  const meQuery = useCurrentUser();
  const logout = useLogoutMutation();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (groupId !== undefined && e.key === 'n') {
        e.preventDefault();
        void navigate(`/houses/${groupId}/add`);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => { window.removeEventListener('keydown', onKeyDown); };
  }, [groupId, navigate]);

  const navLinkStyle = ({ isActive }: { isActive: boolean }) => ({
    padding: '0.4rem 0.75rem',
    textDecoration: 'none',
    fontWeight: isActive ? 700 : 500,
    borderBottom: isActive ? '2.5px solid var(--sindoor)' : '2.5px solid transparent',
    color: isActive ? 'var(--ink)' : 'var(--ink-muted)',
    whiteSpace: 'nowrap' as const,
  });

  return (
    <div className="khata-shell">
      <header
        className="no-print"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          paddingBottom: '0.75rem',
          borderBottom: '2px solid var(--ink)',
          marginBottom: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link to="/houses" style={{ textDecoration: 'none' }}>
            <span
              className="riso-heading"
              data-text={COPY.brand.title}
              style={{ fontSize: '1.75rem' }}
            >
              {COPY.brand.title}
            </span>
          </Link>
          <span className="devanagari-accent" style={{ color: 'var(--sindoor)', fontSize: '1rem' }}>
            {COPY.brand.hindiAccent}
          </span>
          {houseName !== undefined ? (
            <span style={{ fontWeight: 700, fontSize: '1rem' }}>
              / {houseName}
              {inviteCode !== undefined ? (
                <span
                  className="mono-num"
                  style={{
                    marginLeft: '0.5rem',
                    fontSize: '0.8rem',
                    color: 'var(--cobalt)',
                    border: '1px solid var(--ink)',
                    padding: '0.1rem 0.35rem',
                    borderRadius: '2px',
                  }}
                >
                  {inviteCode}
                </span>
              ) : null}
            </span>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <CommandPalette activeGroupId={groupId} />
          {meQuery.data !== undefined ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Avatar name={meQuery.data.name} size={24} />
              <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>{meQuery.data.name}</span>
            </span>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              logout.mutate(undefined, {
                onSuccess: () => {
                  void navigate('/auth');
                },
              });
            }}
          >
            {COPY.auth.signOut}
          </Button>
        </div>
      </header>

      {groupId !== undefined ? (
        <nav
          aria-label="House sections"
          className="no-print"
          style={{
            display: 'flex',
            gap: '0.25rem',
            overflowX: 'auto',
            borderBottom: '1px solid var(--rule)',
            marginBottom: '1.25rem',
            paddingBottom: '0.15rem',
          }}
        >
          <NavLink to={`/houses/${groupId}`} end style={navLinkStyle}>
            {COPY.nav.khata}
          </NavLink>
          <NavLink to={`/houses/${groupId}/add`} style={navLinkStyle}>
            {COPY.nav.add} <Kbd>n</Kbd>
          </NavLink>
          <NavLink to={`/houses/${groupId}/settle`} style={navLinkStyle}>
            {COPY.nav.settle}
          </NavLink>
          <NavLink to={`/houses/${groupId}/recurring`} style={navLinkStyle}>
            {COPY.nav.recurring}
          </NavLink>
          <NavLink to={`/houses/${groupId}/statement`} style={navLinkStyle}>
            {COPY.nav.statement}
          </NavLink>
          <NavLink to={`/houses/${groupId}/activity`} style={navLinkStyle}>
            {COPY.nav.passbook}
          </NavLink>
        </nav>
      ) : null}

      <main>{children}</main>
    </div>
  );
}
