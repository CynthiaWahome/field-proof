/* eslint-disable react-refresh/only-export-components --
   That rule keeps Fast Refresh working by asking a module to export components
   only. This file is imported by tests, never by the dev server, so the rule
   protects nothing here -- and splitting a four-line helper across two files to
   satisfy it would be worse than the warning. */
import { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * A QueryClient wrapper for tests.
 *
 * Components that read shared server state now do it through react-query, so
 * rendering one without a provider throws "No QueryClient set". Rather than
 * wrapping ad hoc in each file, this keeps one place to change when the app's
 * provider stack grows.
 *
 * Retries are off and the cache is not shared between tests: a retry turns a
 * deliberate failure into a timeout, and a shared cache lets one test's data
 * leak into the next.
 */
export function makeTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 0, refetchOnWindowFocus: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

export function withQueryClient(ui: ReactNode) {
  return <QueryClientProvider client={makeTestQueryClient()}>{ui}</QueryClientProvider>;
}

/** For renderHook, which takes a wrapper component rather than an element. */
export function QueryWrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={makeTestQueryClient()}>{children}</QueryClientProvider>;
}
