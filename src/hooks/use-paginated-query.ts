import { useState, useCallback, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

type TableName = keyof Database['public']['Tables'];

type SupabaseQuery = {
  eq: (key: string, value: unknown) => SupabaseQuery;
  order: (column: string, options?: { ascending?: boolean }) => SupabaseQuery;
  range: (from: number, to: number) => SupabaseQuery;
} & PromiseLike<{ data: unknown; count: number | null; error: unknown }>;

interface PaginatedQueryOptions {
  table: string;
  pageSize?: number;
  filters?: Record<string, unknown>;
  orderBy?: { column: string; ascending?: boolean };
  enabled?: boolean;
}

/**
 * Generic hook for paginated Supabase queries.
 * Handles page state, count, and reload.
 */
export function usePaginatedQuery<T = unknown>({
  table,
  pageSize = 10,
  filters = {},
  orderBy = { column: 'created_at', ascending: false },
  enabled = true,
}: PaginatedQueryOptions) {
  const [data, setData] = useState<T[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);

  const totalPages = Math.ceil(count / pageSize);

  const load = useCallback(
    async (p: number = page) => {
      if (!enabled) return;

      const from = p * pageSize;
      let query = supabase
        .from(table as TableName)
        .select('*', { count: 'exact' }) as unknown as SupabaseQuery;

      Object.entries(filters).forEach(([key, value]) => {
        query = query.eq(key, value);
      });

      query = query
        .order(orderBy.column, { ascending: orderBy.ascending ?? false })
        .range(from, from + pageSize - 1);

      const { data: rows, count: total } = await query;
      setData((rows || []) as T[]);
      setCount(total || 0);
      setLoading(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, pageSize, JSON.stringify(filters), orderBy.column, orderBy.ascending, enabled, page]
  );

  useEffect(() => {
    load(page);
  }, [load, page]);

  const reload = useCallback(
    (resetPage?: boolean) => {
      if (resetPage) {
        setPage(0);
        load(0);
      } else {
        load(page);
      }
    },
    [load, page]
  );

  return { data, count, page, setPage, totalPages, loading, reload };
}

/**
 * Fetch a single aggregate value (e.g. sum of amounts) from a table.
 */
export async function fetchSum(
  table: string,
  column: string,
  filters: Record<string, unknown> = {}
): Promise<number> {
  let query = supabase.from(table as TableName).select(column) as unknown as SupabaseQuery;
  Object.entries(filters).forEach(([key, value]) => {
    query = query.eq(key, value);
  });
  const { data } = await query;
  const rows = (data || []) as unknown as Record<string, unknown>[];
  return rows.reduce(
    (sum: number, row) => sum + (Number(row[column]) || 0),
    0
  );
}
