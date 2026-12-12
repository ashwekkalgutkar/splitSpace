import * as RadixToast from '@radix-ui/react-toast';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

interface ToastMessage {
  readonly id: number;
  readonly title: string;
  readonly description?: string | undefined;
  readonly tone: 'info' | 'error';
}

interface ToastContextValue {
  readonly pushToast: (msg: {
    readonly title: string;
    readonly description?: string;
    readonly tone?: 'info' | 'error';
  }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (ctx === null) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [messages, setMessages] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (msg: { readonly title: string; readonly description?: string; readonly tone?: 'info' | 'error' }) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setMessages((prev) => [
        ...prev,
        { id, title: msg.title, description: msg.description, tone: msg.tone ?? 'info' },
      ]);
    },
    [],
  );

  const dismiss = useCallback((id: number) => {
    setMessages((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      <RadixToast.Provider swipeDirection="right" duration={4500}>
        {children}
        {messages.map((item) => (
          <RadixToast.Root
            key={item.id}
            open
            onOpenChange={(open) => {
              if (!open) dismiss(item.id);
            }}
            className={`khata-toast-root ${item.tone === 'error' ? 'khata-toast-root--error' : ''}`.trim()}
          >
            <div>
              <RadixToast.Title style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                {item.title}
              </RadixToast.Title>
              {item.description !== undefined ? (
                <RadixToast.Description
                  style={{ fontSize: '0.825rem', color: 'var(--ink-muted)', marginTop: '0.2rem' }}
                >
                  {item.description}
                </RadixToast.Description>
              ) : null}
            </div>
            <RadixToast.Close
              aria-label="Dismiss notification"
              className="khata-btn khata-btn--ghost khata-btn--sm"
            >
              ×
            </RadixToast.Close>
          </RadixToast.Root>
        ))}
        <RadixToast.Viewport className="khata-toast-viewport" />
      </RadixToast.Provider>
    </ToastContext.Provider>
  );
}
