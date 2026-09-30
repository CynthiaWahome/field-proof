import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';

export interface ActiveProject {
  id: string;
  name: string;
  is_active: boolean;
}

/**
 * The query key for the worker's currently active project.
 *
 * Exported so the mutation that changes it can invalidate it by name. That is the
 * whole point of the rewrite: the app already knows the moment this value
 * changes, because the app is what changes it.
 */
export const activeProjectKey = (userId: string | undefined) =>
  ['active-project', userId] as const;

/**
 * The worker's active project.
 *
 * Previously this polled every three seconds, and so did BottomNav -- two
 * independent timers asking the same question. Measured against a production log
 * export that was 229 of 703 requests in nineteen minutes, roughly twelve a
 * minute from one idle tab, for a flag that changes a few times a day.
 *
 * The cost of polling scales with how often you ask; its value scales with how
 * often the answer changes. When those diverge by four orders of magnitude the
 * mechanism is wrong, not the interval -- so there is no interval here.
 *
 * What replaces it:
 *
 *   - one fetch when a consumer first needs it
 *   - a refetch when the window regains focus or the network returns
 *   - an explicit invalidation from the code that activates a project
 *
 * Both callers share this key, so react-query dedupes them into a single request
 * no matter how many components mount. That also fixes a defect the interval had
 * and nobody had noticed: setInterval does not await, so on a slow connection
 * requests overlapped and could resolve out of order, letting a stale response
 * overwrite a fresh one.
 */
export function useActiveProject() {
  const { user } = useAuth();

  const query = useQuery({
    queryKey: activeProjectKey(user?.id),
    enabled: !!user,
    // `signal` comes from react-query, which aborts it when the query is
    // cancelled -- a consumer unmounting, or a refetch superseding this one.
    // Supabase forwards it to the underlying fetch, so a cancelled query stops
    // the request rather than leaving it in flight to resolve into nothing.
    queryFn: async ({ signal }): Promise<ActiveProject | null> => {
      // A deadline on top of that, because cancellation covers "we no longer
      // want this" and not "the network never answered". Built from a plain
      // AbortController rather than AbortSignal.timeout(): this ships into an
      // Android WebView whose version is not something we control, and the
      // static helpers are newer than the constructor.
      const deadline = new AbortController();
      const timer = setTimeout(() => deadline.abort(new Error('active project lookup timed out')), 8000);
      signal.addEventListener('abort', () => deadline.abort(signal.reason), { once: true });

      try {
        const { data, error } = await supabase
          .from('field_worker_projects')
          .select('id, name, is_active')
          .eq('field_worker_id', user!.id)
          .eq('is_active', true)
          .abortSignal(deadline.signal)
          .maybeSingle();

        // Thrown, not swallowed. The old version discarded the error and
        // reported "no active project", which is a different and far more
        // misleading claim than admitting the check failed.
        if (error) throw error;
        return (data as ActiveProject | null) ?? null;
      } finally {
        clearTimeout(timer);
      }
    },
  });

  return {
    project: query.data ?? null,
    loading: query.isPending,
    hasActiveProject: !!query.data,
    /** Present so a consumer can tell "no active project" from "could not check". */
    error: query.error,
  };
}
