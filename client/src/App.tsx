import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, lazy, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { useCurrentUser } from './api/hooks';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PaperGrain, Skeleton, ToastProvider } from './components/primitives';

const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })),
);
const HousesPage = lazy(() =>
  import('./pages/HousesPage').then((m) => ({ default: m.HousesPage })),
);
const KhataPage = lazy(() =>
  import('./pages/KhataPage').then((m) => ({ default: m.KhataPage })),
);
const AddEntryPage = lazy(() =>
  import('./pages/AddEntryPage').then((m) => ({ default: m.AddEntryPage })),
);
const SettleUpPage = lazy(() =>
  import('./pages/SettleUpPage').then((m) => ({ default: m.SettleUpPage })),
);
const RecurringPage = lazy(() =>
  import('./pages/RecurringPage').then((m) => ({ default: m.RecurringPage })),
);
const StatementPage = lazy(() =>
  import('./pages/StatementPage').then((m) => ({ default: m.StatementPage })),
);
const PassbookPage = lazy(() =>
  import('./pages/PassbookPage').then((m) => ({ default: m.PassbookPage })),
);
const StyleguidePage = lazy(() =>
  import('./pages/StyleguidePage').then((m) => ({ default: m.StyleguidePage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ children }: { readonly children: ReactNode }) {
  const meQuery = useCurrentUser();
  if (meQuery.isLoading) {
    return (
      <main className="khata-shell">
        <Skeleton rows={4} />
      </main>
    );
  }
  if (meQuery.isError || meQuery.data === undefined) {
    return <Navigate to="/auth" replace />;
  }
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Suspense
      fallback={
        <main className="khata-shell">
          <Skeleton rows={5} />
        </main>
      }
    >
      <Routes>
        <Route path="/" element={<Navigate to="/houses" replace />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/styleguide" element={<StyleguidePage />} />
        <Route
          path="/houses"
          element={
            <ProtectedRoute>
              <HousesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/houses/:groupId"
          element={
            <ProtectedRoute>
              <KhataPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/houses/:groupId/add"
          element={
            <ProtectedRoute>
              <AddEntryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/houses/:groupId/settle"
          element={
            <ProtectedRoute>
              <SettleUpPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/houses/:groupId/recurring"
          element={
            <ProtectedRoute>
              <RecurringPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/houses/:groupId/statement"
          element={
            <ProtectedRoute>
              <StatementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/houses/:groupId/activity"
          element={
            <ProtectedRoute>
              <PassbookPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <PaperGrain />
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
