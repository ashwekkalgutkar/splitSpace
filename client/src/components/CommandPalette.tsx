import { Command } from 'cmdk';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useGroupsQuery } from '../api/hooks';
import { COPY } from '../copy';
import { Kbd } from './primitives';

export function CommandPalette({
  activeGroupId,
}: {
  readonly activeGroupId?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const groupsQuery = useGroupsQuery();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => { window.removeEventListener('keydown', onKeyDown); };
  }, []);

  function go(path: string) {
    setOpen(false);
    void navigate(path);
  }

  if (!open) {
    return (
      <button
        type="button"
        className="khata-btn khata-btn--secondary khata-btn--sm no-print"
        onClick={() => { setOpen(true); }}
      >
        <span>{COPY.nav.commandTrigger}</span>
        <Kbd>Ctrl K</Kbd>
      </button>
    );
  }

  return (
    <div
      className="khata-dialog-overlay"
      role="presentation"
      onClick={() => { setOpen(false); }}
    >
      <div
        className="khata-dialog-content"
        role="dialog"
        aria-label="Command palette"
        onClick={(e) => { e.stopPropagation(); }}
        style={{ padding: 0 }}
      >
        <Command label="Khata actions">
          <div style={{ padding: '0.75rem 1rem', borderBottom: '1.5px solid var(--ink)' }}>
            <Command.Input
              autoFocus
              placeholder="Jump to house, add entry, settle up..."
              style={{
                width: '100%',
                border: 'none',
                background: 'transparent',
                fontFamily: 'var(--font-ui)',
                fontSize: '1rem',
                color: 'var(--ink)',
                outline: 'none',
              }}
            />
          </div>
          <Command.List style={{ maxHeight: '320px', overflowY: 'auto', padding: '0.5rem' }}>
            <Command.Empty style={{ padding: '1rem', color: 'var(--ink-muted)' }}>
              No matching command.
            </Command.Empty>

            {activeGroupId !== undefined ? (
              <Command.Group heading="Current house">
                <Command.Item
                  className="khata-select-item"
                  onSelect={() => { go(`/houses/${activeGroupId}/add`); }}
                >
                  {COPY.nav.add} (n)
                </Command.Item>
                <Command.Item
                  className="khata-select-item"
                  onSelect={() => { go(`/houses/${activeGroupId}/settle`); }}
                >
                  {COPY.nav.settle}
                </Command.Item>
                <Command.Item
                  className="khata-select-item"
                  onSelect={() => { go(`/houses/${activeGroupId}`); }}
                >
                  {COPY.nav.khata}
                </Command.Item>
                <Command.Item
                  className="khata-select-item"
                  onSelect={() => { go(`/houses/${activeGroupId}/recurring`); }}
                >
                  {COPY.nav.recurring}
                </Command.Item>
                <Command.Item
                  className="khata-select-item"
                  onSelect={() => { go(`/houses/${activeGroupId}/statement`); }}
                >
                  {COPY.nav.statement}
                </Command.Item>
                <Command.Item
                  className="khata-select-item"
                  onSelect={() => { go(`/houses/${activeGroupId}/activity`); }}
                >
                  {COPY.nav.passbook}
                </Command.Item>
              </Command.Group>
            ) : null}

            <Command.Group heading="Switch house">
              <Command.Item className="khata-select-item" onSelect={() => { go('/houses'); }}>
                {COPY.nav.houses}
              </Command.Item>
              {(groupsQuery.data ?? []).map((grp) => (
                <Command.Item
                  key={grp.id}
                  className="khata-select-item"
                  onSelect={() => { go(`/houses/${grp.id}`); }}
                >
                  {grp.name} ({grp.inviteCode})
                </Command.Item>
              ))}
            </Command.Group>

            <Command.Group heading="System">
              <Command.Item className="khata-select-item" onSelect={() => { go('/styleguide'); }}>
                Styleguide
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
