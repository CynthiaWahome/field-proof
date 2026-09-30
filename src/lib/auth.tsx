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
import { logger } from '@/lib/logger';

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
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [roleLoading, setRoleLoading] = useState(false);
  const [isVerified, setIsVerified] = useState(false);

  const fetchRole = async (userId: string): Promise<AppRole | null> => {
    try {
      // With no network this query neither resolves nor fails quickly, and the
      // caller's loading flag was gated on it -- which is how the app came to sit
      // on its logo spinner indefinitely offline. sync.ts has always wrapped
      // uploads in a deadline; the auth queries never got one.
      const { data, error } = await Promise.race([
        supabase.from("user_roles").select("role").eq("user_id", userId),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error(`role lookup exceeded ${ROLE_QUERY_TIMEOUT_MS}ms`)),
            ROLE_QUERY_TIMEOUT_MS,
          ),
        ),
      ]);
      if (error) {
        logger.error('auth.fetch_role_failed', { error });
        return null;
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
      return null;
    }
  };

  /**
   * Start a role fetch for the given user and track in-flight state so
   * consumers never see a momentary role=null flash between verification and
   * the query returning.
   */
  const loadRole = (userId: string, mounted: { current: boolean }) => {
    setRoleLoading(true);
    void fetchRole(userId)
      .then((userRole) => {
        // The role decides which half of the app someone lands in, so a wrong
        // landing page is usually a wrong role rather than a routing bug.
        logger.info('auth.role_resolved', { role: userRole ?? 'none' });
        if (mounted.current) setRole(userRole);
      })
      .finally(() => {
        // Always clears, whatever happened. The mount-time safety net fires once
        // and was already spent by the time onAuthStateChange started a second
        // lookup, so a hung query left this flag true and the spinner forever.
        if (mounted.current) setRoleLoading(false);
      });
  };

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

        if (session?.user && verified) {
          loadRole(session.user.id, mounted);
          startAutoSync();
        } else {
          setRole(null);
          setRoleLoading(false);
        }
      } catch (err) {
        logger.error('auth.init_threw', { error: err });
        if (mounted.current) {
          setLoading(false);
          setRoleLoading(false);
        }
      }
    };

    // Safety net: never block the UI indefinitely if getSession hangs.
    const timeout = setTimeout(() => {
      if (mounted.current) {
        setLoading(false);
        setRoleLoading(false);
      }
    }, 5000);

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted.current) return;

      setSession(session);
      setUser(session?.user ?? null);

      const verified = !!session?.user?.email_confirmed_at;
      setIsVerified(verified);
      // SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED and so on. Reading these in order
      // is how a confusing session turns into a sequence.
      logger.info('auth.state_changed', { event, hasSession: !!session, verified });

      setLoading(false);

      if (session?.user && verified) {
        loadRole(session.user.id, mounted);
        startAutoSync();
      } else {
        setRole(null);
        setRoleLoading(false);
      }
    });

    return () => {
      mounted.current = false;
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signOut = async () => {
    logger.info('auth.sign_out_started');
    setSession(null);
    setUser(null);
    setRole(null);
    setRoleLoading(false);
    setIsVerified(false);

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
