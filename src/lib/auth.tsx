import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { AUTH_DELAY_MS } from './constants';
import { startAutoSync } from './sync';
import { clearSignedUrlCache } from './photo-urls';
import { logger } from '@/lib/logger';
import { withTimeout } from '@/lib/with-timeout';
import { useQuery, useQueryClient } from '@tanstack/react-query';

export type AppRole =
  | "field_worker"
  | "admin"
  | "supervisor"
  | "manager"
  | "auditor";

interface AuthContextType {
  session: Session | null;
  user: User | null;
  role: AppRole | null;
  loading: boolean;
  /** True while the role is being fetched from the DB after a verified sign-in.
   *  Consumers should treat roleLoading=true the same as loading=true so they
   *  don't flash "Account Pending" before the query returns. */
  roleLoading: boolean;
  isVerified: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  role: null,
  loading: true,
  roleLoading: false,
  isVerified: false,
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

/**
 * How long to wait for a role before giving up and rendering the app without
 * one. Offline this is the difference between a decision and a hang.
 */
const ROLE_QUERY_TIMEOUT_MS = 8000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isVerified, setIsVerified] = useState(false);
  const queryClient = useQueryClient();

  const fetchRole = async (userId: string): Promise<AppRole | null> => {
    try {
      // With no network this query neither resolves nor fails quickly, and the
      // caller's loading flag was gated on it -- which is how the app came to sit
      // on its logo spinner indefinitely offline. sync.ts has always wrapped
      // uploads in a deadline; the auth queries never got one.
      const { data, error } = await withTimeout(
        supabase.from("user_roles").select("role").eq("user_id", userId),
        ROLE_QUERY_TIMEOUT_MS,
        'role lookup',
      );
      if (error) {
        // Thrown, not swallowed. react-query can then retry a transient failure,
        // and a genuine one surfaces as an error rather than masquerading as
        // "this person has no role" -- which are different facts with different
        // consequences for what someone is allowed to see.
        logger.error('auth.fetch_role_failed', { error });
        throw error;
      }
      if (!data || data.length === 0) return null;
      const priority: AppRole[] = [
        "admin",
        "manager",
        "supervisor",
        "auditor",
        "field_worker",
      ];
      const roles = data.map((d) => d.role as AppRole);
      return priority.find((r) => roles.includes(r)) || roles[0];
    } catch (err) {
      logger.error('auth.fetch_role_threw', { error: err });
      throw err;
    }
  };

  /**
   * Start a role fetch for the given user and track in-flight state so
   * consumers never see a momentary role=null flash between verification and
   * the query returning.
   */
  /**
   * The role, as a keyed query rather than three imperative fetches.
   *
   * It used to be loaded by calling loadRole from initAuth and again from
   * onAuthStateChange, which fires both INITIAL_SESSION and SIGNED_IN -- three
   * lookups of the same value on every page load, visible as three identical
   * auth.role_resolved lines one millisecond apart. It also refetched on every
   * TOKEN_REFRESHED, for a value that cannot have changed.
   *
   * Keyed on the user id, so it runs once per user and not once per event. A
   * token refresh leaves the key untouched and therefore refetches nothing.
   *
   * It also removes a latent correctness problem: two fetches in flight had no
   * ordering guarantee, so an older response could resolve last and leave a
   * stale role in state. Not observed -- all three agreed, because nothing
   * changed between them -- but it was only ever luck.
   */
  const roleQuery = useQuery({
    queryKey: ['user-role', user?.id],
    enabled: !!user && isVerified,
    staleTime: 5 * 60 * 1000,
    // 'always', not the online-only default. Offline with no cached role the
    // default pauses the query -- it reports itself as pending and never
    // attempts, so roleLoading would stay true and ProtectedRoute would spin
    // indefinitely. That is precisely the hang #72 removed, arriving through a
    // different door. Attempting and failing gives ProtectedRoute the resolved
    // state it needs to offer a retry, and fetchRole's own deadline bounds it.
    networkMode: 'always',
    retry: 1,
    queryFn: async () => {
      const resolved = await fetchRole(user!.id);
      // The role decides which half of the app someone lands in, so a wrong
      // landing page is usually a wrong role rather than a routing bug.
      logger.info('auth.role_resolved', { role: resolved ?? 'none' });
      return resolved;
    },
  });

  const role = roleQuery.data ?? null;

  // Precise on purpose: a disabled query reports itself as pending in v5, so
  // `isPending` alone would leave a signed-out visitor looking like one whose
  // role is still loading.
  //
  // `fetchStatus !== 'paused'` as well: a paused query reports pending without
  // ever running, and treating that as "still loading" is how a spinner becomes
  // permanent. Belt and braces alongside networkMode above.
  const roleLoading =
    !!user && isVerified && roleQuery.isPending && roleQuery.fetchStatus !== 'paused';

  useEffect(() => {
    // Use an object ref so the cleanup closure can flip it without re-renders.
    const mounted = { current: true };

    const initAuth = async () => {
      try {
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();
        if (error) {
          logger.error('auth.get_session_failed', { error });
        }
        if (!mounted.current) return;

        setSession(session);
        setUser(session?.user ?? null);

        // email_confirmed_at is the correct Supabase field.
        // The non-existent email_verified property always returns undefined.
        const verified = !!session?.user?.email_confirmed_at;
        setIsVerified(verified);
        logger.info('auth.session_restored', { hasSession: !!session, verified });

        setLoading(false);

        // The role query keys off user and isVerified, so it starts itself and
        // runs once -- there is nothing to trigger here.
        if (session?.user && verified) startAutoSync();
      } catch (err) {
        logger.error('auth.init_threw', { error: err });
        if (mounted.current) setLoading(false);
      }
    };

    // Safety net: never block the UI indefinitely if getSession hangs.
    // Safety net for getSession only. roleLoading is derived from the query now,
    // so it no longer needs rescuing by a timer -- which is what made the old
    // one-shot version unable to cover a lookup started later.
    const timeout = setTimeout(() => {
      if (mounted.current) setLoading(false);
    }, 5000);

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted.current) return;

      // A sign-out delivered through this handler, for example when a
      // token is revoked or a sign-out occurs in another tab, must clear
      // URLs minted under the previous session even when it did not come
      // through the explicit signOut() function below.
      if (event === 'SIGNED_OUT') {
        clearSignedUrlCache();
      }

      setSession(session);
      setUser(session?.user ?? null);

      const verified = !!session?.user?.email_confirmed_at;
      setIsVerified(verified);
      // SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED and so on. Reading these in order
      // is how a confusing session turns into a sequence.
      logger.info('auth.state_changed', { event, hasSession: !!session, verified });

      setLoading(false);

      if (session?.user && verified) startAutoSync();
    });

    return () => {
      mounted.current = false;
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    logger.info('auth.sign_out_started');
    setSession(null);
    setUser(null);
    setIsVerified(false);
    // Clearing the user disables the role query and drops its cached value with
    // the key, so there is no stale role left behind for the next person to
    // sign in on this device.
    queryClient.removeQueries({ queryKey: ['user-role'] });
    // Signed URLs were minted under this session; the next worker on this
    // device must not be served them from the in-memory cache.
    clearSignedUrlCache();

    try {
      await Promise.race([
        supabase.auth.signOut({ scope: "local" }),
        new Promise((resolve) => setTimeout(resolve, AUTH_DELAY_MS)),
      ]);
    } catch (err) {
      logger.error('auth.sign_out_threw', { error: err });
    }
  };

  return (
    <AuthContext.Provider
      value={{ session, user, role, roleLoading, loading, isVerified, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}
