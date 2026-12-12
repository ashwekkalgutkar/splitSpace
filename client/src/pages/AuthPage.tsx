import { loginInputSchema, registerInputSchema } from '@splitspace/shared';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { formatApiErrorMessage } from '../api/client';
import { useLoginMutation, useRegisterMutation } from '../api/hooks';
import { Button, Input, Stamp } from '../components/primitives';
import { COPY } from '../copy';
import { pickTagline } from '../lib/lineOfTheDay';

const TAGLINE_LAST_INDEX_KEY = 'splitspace.auth.lastTaglineIndex';

function getAuthTagline(): string {
  const lines = COPY.brand.authTaglines;
  let selectedIndex: number;

  try {
    const storedIndex = window.localStorage.getItem(TAGLINE_LAST_INDEX_KEY);
    const parsedIndex = storedIndex === null ? null : Number(storedIndex);
    const lastIndex =
      storedIndex !== null && storedIndex.trim() !== '' && Number.isInteger(parsedIndex)
        ? parsedIndex
        : null;
    selectedIndex = pickTagline(lines, lastIndex);
    window.localStorage.setItem(TAGLINE_LAST_INDEX_KEY, String(selectedIndex));
  } catch {
    selectedIndex = pickTagline(lines, null);
  }

  const selectedLine = lines[selectedIndex];
  if (selectedLine === undefined) {
    throw new Error('Tagline picker returned an invalid index');
  }
  return selectedLine;
}

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [tagline] = useState(() => getAuthTagline());

  const navigate = useNavigate();
  const login = useLoginMutation();
  const register = useRegisterMutation();

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (mode === 'login') {
      const parsed = loginInputSchema.safeParse({ email, password });
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? 'Invalid credentials');
        return;
      }
      login.mutate(parsed.data, {
        onSuccess: () => {
          void navigate('/houses');
        },
        onError: (err) => {
          setFormError(formatApiErrorMessage(err));
        },
      });
    } else {
      const parsed = registerInputSchema.safeParse({ name, email, password });
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? 'Invalid registration details');
        return;
      }
      register.mutate(parsed.data, {
        onSuccess: () => {
          void navigate('/houses');
        },
        onError: (err) => {
          setFormError(formatApiErrorMessage(err));
        },
      });
    }
  }

  function handleDemoHouse() {
    setFormError(null);
    login.mutate(
      { email: 'demo@splitspace.in', password: 'splitspace123' },
      {
        onSuccess: () => {
          void navigate('/houses');
        },
        onError: (err) => {
          setFormError(formatApiErrorMessage(err));
        },
      },
    );
  }

  const pending = login.isPending || register.isPending;

  return (
    <main className="khata-shell" style={{ maxWidth: '580px', paddingTop: '3rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '1rem',
        }}
      >
        <div>
          <h1
            className="riso-heading"
            data-text={COPY.brand.title}
            style={{ fontSize: 'clamp(2.6rem, 8vw, 4.25rem)' }}
          >
            {COPY.brand.title}
          </h1>
          <p style={{ marginTop: '0.6rem', fontSize: '1.15rem', fontWeight: 600 }}>{tagline}</p>
        </div>
        <Stamp label={COPY.stamps.settled} seedId="auth-cover" tone="cobalt" />
      </div>

      <section
        className="ruled-ledger"
        style={{ marginTop: '1.5rem', padding: '1.25rem 1rem 1.5rem 3.25rem' }}
      >
        <h2 style={{ marginTop: 0, fontFamily: 'var(--font-display)', fontSize: '1.35rem' }}>
          {mode === 'login' ? COPY.auth.signInHeading : COPY.auth.registerHeading}
        </h2>

        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
        >
          {mode === 'register' ? (
            <Input
              label={COPY.auth.nameLabel}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
              }}
              autoComplete="name"
              required
            />
          ) : null}

          <Input
            label={COPY.auth.emailLabel}
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
            }}
            autoComplete="email"
            required
          />

          <Input
            label={COPY.auth.passwordLabel}
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
            }}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
          />

          {formError !== null ? (
            <p className="khata-error-text" role="alert">
              {formError}
            </p>
          ) : null}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
            <Button type="submit" variant="primary" disabled={pending}>
              {mode === 'login' ? COPY.auth.signInCta : COPY.auth.registerCta}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setFormError(null);
                setMode((prev) => (prev === 'login' ? 'register' : 'login'));
              }}
            >
              {mode === 'login' ? COPY.auth.switchToRegister : COPY.auth.switchToLogin}
            </Button>
          </div>
        </form>
      </section>

      <div
        style={{
          marginTop: '1.25rem',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleDemoHouse}
          disabled={pending}
        >
          {COPY.auth.demoHouseButton}
        </Button>
        <span style={{ fontSize: '0.8125rem', color: 'var(--ink-muted)' }}>
          {COPY.auth.demoHouseHint}
        </span>
      </div>
    </main>
  );
}
