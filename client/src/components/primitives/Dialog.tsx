import * as RadixDialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';

export interface DialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly description?: string;
  readonly trigger?: ReactNode;
  readonly children: ReactNode;
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  trigger,
  children,
}: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger !== undefined ? <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger> : null}
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="khata-dialog-overlay" />
        <RadixDialog.Content className="khata-dialog-content">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: '0.75rem',
              marginBottom: '0.75rem',
            }}
          >
            <RadixDialog.Title
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: '1.25rem',
              }}
            >
              {title}
            </RadixDialog.Title>
            <RadixDialog.Close
              aria-label="Close dialog"
              className="khata-btn khata-btn--ghost khata-btn--sm"
            >
              ×
            </RadixDialog.Close>
          </div>
          {description !== undefined ? (
            <RadixDialog.Description
              style={{ marginTop: 0, marginBottom: '1rem', color: 'var(--ink-muted)' }}
            >
              {description}
            </RadixDialog.Description>
          ) : null}
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
