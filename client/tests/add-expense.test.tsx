import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { ToastProvider } from '../src/components/primitives';
import { COPY } from '../src/copy';
import { AddEntryPage } from '../src/pages/AddEntryPage';

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

function renderAddEntry() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/houses/g1/add']}>
          <Routes>
            <Route path="/houses/:groupId/add" element={<AddEntryPage />} />
            <Route path="/houses/:groupId" element={<div>Khata Home</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('AddEntryPage flow and accessibility', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  test('computes live paise-exact ₹100.00 three-way preview and sends Idempotency-Key', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = getRequestUrl(input);
      if (url.endsWith('/api/auth/me')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { user: { id: 'u1', name: 'Aarav', email: 'a@x.in', createdAt: '2026-01-01' } },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/api/groups/g1')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: 'g1',
                name: 'Flat 4B',
                inviteCode: 'FLAT4BIN',
                createdBy: 'u1',
                createdAt: '2026-01-01',
                members: [
                  { userId: 'u1', name: 'Aarav', email: 'a@x.in', role: 'owner', joinedAt: '2026-01-01' },
                  { userId: 'u2', name: 'Ananya', email: 'b@x.in', role: 'member', joinedAt: '2026-01-01' },
                  { userId: 'u3', name: 'Rohan', email: 'c@x.in', role: 'member', joinedAt: '2026-01-01' },
                ],
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/groups/g1/expenses') && (init?.method ?? 'GET') === 'GET') {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [], nextCursor: null }), { status: 200 }),
        );
      }
      if (url.endsWith('/api/groups/g1/expenses') && init?.method === 'POST') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: 'exp1',
                type: 'expense',
                groupId: 'g1',
                currency: 'INR',
                date: '2026-03-10',
                payerId: 'u1',
                amountPaise: 10000,
                split: { mode: 'equal', participantIds: ['u1', 'u2', 'u3'] },
                shares: [
                  { userId: 'u1', amountPaise: 3334 },
                  { userId: 'u2', amountPaise: 3333 },
                  { userId: 'u3', amountPaise: 3333 },
                ],
                description: 'Groceries',
                category: 'groceries',
                createdBy: 'u1',
                createdAt: '2026-03-10T00:00:00.000Z',
              },
            }),
            { status: 201 },
          ),
        );
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });

    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    const { container } = renderAddEntry();

    const amountField = await screen.findByLabelText(COPY.addEntry.amountLabel);
    await user.type(amountField, '100.00');
    await user.type(screen.getByLabelText(COPY.addEntry.descriptionLabel), 'Groceries');

    expect(await screen.findByText('₹33.34')).toBeInTheDocument();
    expect(screen.getAllByText('₹33.33')).toHaveLength(2);

    const axeResults = await axe.run(container);
    expect(axeResults.violations).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: COPY.addEntry.submitCta }));

    await waitFor(() => {
      expect(screen.getByText('Khata Home')).toBeInTheDocument();
    });

    const postCall = fetchMock.mock.calls.find(
      ([input, opts]) =>
        getRequestUrl(input).endsWith('/api/groups/g1/expenses') && opts?.method === 'POST',
    );
    expect(postCall).toBeDefined();
    const headers = postCall?.[1]?.headers as Record<string, string>;
    expect(headers['Idempotency-Key']).toBeTruthy();
  });

  test('displays clear error when backend returns 409 IDEMPOTENCY_KEY_REUSED', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = getRequestUrl(input);
      if (url.endsWith('/api/auth/me')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { user: { id: 'u1', name: 'Aarav', email: 'a@x.in', createdAt: '2026-01-01' } },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/api/groups/g1')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: 'g1',
                name: 'Flat 4B',
                inviteCode: 'FLAT4BIN',
                createdBy: 'u1',
                createdAt: '2026-01-01',
                members: [
                  { userId: 'u1', name: 'Aarav', email: 'a@x.in', role: 'owner', joinedAt: '2026-01-01' },
                ],
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/api/groups/g1/expenses') && init?.method === 'POST') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: 'IDEMPOTENCY_KEY_REUSED', message: 'Reused key' },
            }),
            { status: 409 },
          ),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], nextCursor: null }), { status: 200 }));
    });

    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderAddEntry();

    await user.type(await screen.findByLabelText(COPY.addEntry.amountLabel), '50.00');
    await user.type(screen.getByLabelText(COPY.addEntry.descriptionLabel), 'Coffee');
    await user.click(screen.getByRole('button', { name: COPY.addEntry.submitCta }));

    expect(await screen.findByText(COPY.errors.idempotencyReused)).toBeInTheDocument();
  });
});
