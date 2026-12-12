import { useState } from 'react';
import { Link } from 'react-router-dom';

import {
  Avatar,
  Button,
  Dialog,
  Input,
  Kbd,
  Popover,
  Select,
  Skeleton,
  Stamp,
  Tally,
  useToast,
} from '../components/primitives';
import { COPY } from '../copy';

export function StyleguidePage() {
  const [selectVal, setSelectVal] = useState('equal');
  const [dialogOpen, setDialogOpen] = useState(false);
  const { pushToast } = useToast();

  return (
    <main className="khata-shell">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h1 className="riso-heading" data-text="The House Khata — Styleguide" style={{ fontSize: '2.25rem' }}>
          The House Khata — Styleguide
        </h1>
        <Link to="/houses" className="khata-btn khata-btn--secondary khata-btn--sm">
          {COPY.nav.houses}
        </Link>
      </div>
      <p style={{ color: 'var(--ink-muted)' }}>{COPY.brand.tagline}</p>

      <section className="halftone-panel" style={{ marginTop: '1.5rem' }}>
        <h2 style={{ marginTop: 0, fontFamily: 'var(--font-display)' }}>Inks & Tokens</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          {[
            ['Paper', 'var(--paper)'],
            ['Paper 2', 'var(--paper-2)'],
            ['Ink', 'var(--ink)'],
            ['Cobalt', 'var(--cobalt)'],
            ['Sindoor', 'var(--sindoor)'],
            ['Haldi', 'var(--haldi)'],
          ].map(([name, token]) => (
            <div
              key={name}
              style={{
                border: '1.5px solid var(--ink)',
                borderRadius: '2px',
                padding: '0.5rem 0.75rem',
                minWidth: '110px',
              }}
            >
              <div style={{ height: '24px', backgroundColor: token, border: '1px solid var(--ink)' }} />
              <div style={{ marginTop: '0.35rem', fontSize: '0.85rem', fontWeight: 600 }}>{name}</div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginTop: '1.5rem' }} className="ruled-ledger">
        <div style={{ padding: '1rem 0' }}>
          <h2 style={{ marginTop: 0, fontFamily: 'var(--font-display)' }}>Primitives</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
            <Button variant="primary">Primary (Sindoor)</Button>
            <Button variant="cobalt">Cobalt Action</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => { pushToast({ title: 'Khata updated', description: 'Entry written to ledger.' }); }
              }
            >
              Trigger Toast
            </Button>
            <Kbd>n</Kbd>
            <Kbd>Ctrl K</Kbd>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '1rem',
              marginTop: '1.25rem',
            }}
          >
            <Input label="Ledger Amount (₹)" defaultValue="100.00" mono />
            <Select
              label="Split Mode"
              value={selectVal}
              onValueChange={setSelectVal}
              options={[
                { value: 'equal', label: 'Equal' },
                { value: 'exact', label: 'Exact ₹' },
                { value: 'percent', label: 'Percent %' },
                { value: 'shares', label: 'Shares' },
              ]}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', marginTop: '1.25rem', alignItems: 'center' }}>
            <Stamp label={COPY.stamps.paid} seedId="sg-1" tone="cobalt" animate />
            <Stamp label={COPY.stamps.void} seedId="sg-2" tone="sindoor" />
            <Stamp label={COPY.stamps.barabar} seedId="sg-3" tone="ink" />
            <Tally count={7} />
            <Avatar name="Aarav Kulkarni" />
            <Avatar name="Ananya Sharma" />
            <Avatar name="Rohan Nair" />
            <Avatar name="Meera Joshi" />
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem' }}>
            <Dialog
              open={dialogOpen}
              onOpenChange={setDialogOpen}
              title="Khata Dialog"
              description="Restyled Radix Dialog with sharp 2px corners and zero blur."
              trigger={<Button variant="secondary">Open Dialog</Button>}
            >
              <p style={{ marginTop: 0 }}>Ledger confirmation content lives here.</p>
              <Button variant="primary" onClick={() => { setDialogOpen(false); }}>
                Done
              </Button>
            </Dialog>

            <Popover trigger={<Button variant="secondary">Open Popover</Button>}>
              <p style={{ margin: 0, fontSize: '0.875rem' }}>
                Deterministic remainder tie-break uses stable house member order.
              </p>
            </Popover>
          </div>

          <div style={{ marginTop: '1.25rem', maxWidth: '380px' }}>
            <Skeleton rows={3} />
          </div>
        </div>
      </section>
    </main>
  );
}
