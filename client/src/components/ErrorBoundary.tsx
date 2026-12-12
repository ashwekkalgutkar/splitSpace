import { Component, type ErrorInfo, type ReactNode } from 'react';

import { COPY } from '../copy';
import { Button } from './primitives';

interface State {
  readonly hasError: boolean;
}

export class ErrorBoundary extends Component<{ readonly children: ReactNode }, State> {
  public override state: State = { hasError: false };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error boundary transitions to fallback view without noisy console logs.
  }

  public override render() {
    if (this.state.hasError) {
      return (
        <main className="khata-shell">
          <section className="halftone-panel" role="alert">
            <h1 className="riso-heading" data-text={COPY.errors.boundaryTitle}>
              {COPY.errors.boundaryTitle}
            </h1>
            <p style={{ marginTop: '1rem' }}>{COPY.errors.boundaryBody}</p>
            <Button
              variant="primary"
              onClick={() => {
                this.setState({ hasError: false });
                window.location.assign('/houses');
              }}
            >
              {COPY.nav.houses}
            </Button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
