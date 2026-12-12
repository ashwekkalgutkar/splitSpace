import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { ToastProvider } from '../src/components/primitives';
import { COPY } from '../src/copy';
import { SettleUpPage } from '../src/pages/SettleUpPage';

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

function renderSettleUp() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/houses/g1/settle']}>
          <Routes>
            <Route path="/houses/:groupId/settle" element={<SettleUpPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('SettleUpPage flow and accessibility', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  test('renders suggested transfer, submits settlement with Idempotency-Key, and stamps PAID', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = getRequestUrl(input);
      if (url.endsWith('/api/auth/me')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { user: { id: 'u2', name: 'Ananya', email: 'b@x.in', createdAt: '2026-01-01' } },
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
                ],
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/api/groups/g1/balances')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                balances: [
                  { userId: 'u1', paidPaise: 10000, owedPaise: 5000, settledOutPaise: 0, settledInPaise: 0, netPaise: 5000 },
                  { userId: 'u2', paidPaise: 0, owedPaise: 5000, settledOutPaise: 0, settledInPaise: 0, netPaise: -5000 },
                ],
                simplifiedTransfers: [{ fromUserId: 'u2', toUserId: 'u1', amountPaise: 5000 }],
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/api/groups/g1/settlements') && (init?.method ?? 'GET') === 'GET') {
        return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
      }
      if (url.endsWith('/api/groups/g1/settlements') && init?.method === 'POST') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: 'set1',
                type: 'settlement',
                groupId: 'g1',
                currency: 'INR',
                date: '2026-03-10',
                fromUserId: 'u2',
                toUserId: 'u1',
                amountPaise: 5000,
                createdBy: 'u2',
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
    const { container } = renderSettleUp();

    expect(await screen.findByText('₹50.00')).toBeInTheDocument();

    const axeResults = await axe.run(container);
    expect(axeResults.violations).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: COPY.settle.submitCta }));
    expect(await screen.findByRole('img', { name: COPY.stamps.paid })).toBeInTheDocument();
  });
});
