import { Link } from 'react-router-dom';

import { COPY } from '../copy';

export function NotFoundPage() {
  return (
    <main className="khata-shell" style={{ paddingTop: '3rem' }}>
      <section className="halftone-panel">
        <h1 className="riso-heading" data-text={COPY.errors.notFoundTitle}>
          {COPY.errors.notFoundTitle}
        </h1>
        <p style={{ marginTop: '1rem' }}>{COPY.errors.notFoundBody}</p>
        <Link to="/houses" className="khata-btn khata-btn--primary">
          {COPY.nav.houses}
        </Link>
      </section>
    </main>
  );
}
