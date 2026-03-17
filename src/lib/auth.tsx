import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export type AppRole = 'field_worker' | 'admin' | 'supervisor' | 'manager' | 'auditor';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  role: AppRole | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  role: null,
  loading: true,
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchRole = async (userId: string): Promise<AppRole | null> => {
    try {
      const { data, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);
      if (error) {
        console.error('Error fetching role:', error);
        return null;
      }
      if (!data || data.length === 0) return null;
      // Priority: admin > manager > supervisor > auditor > field_worker
      const priority: AppRole[] = ['admin', 'manager', 'supervisor', 'auditor', 'field_worker'];
      const roles = data.map((d) => d.role as AppRole);
      return priority.find((r) => roles.includes(r)) || roles[0];
    } catch (err) {
      console.error('fetchRole exception:', err);
      return null;
    }
  };

  useEffect(() => {
    let mounted = true;

    const initAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) {
          console.error('getSession error:', error);
        }
        if (!mounted) return;

        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);

        if (session?.user) {
          void fetchRole(session.user.id).then((userRole) => {
            if (mounted) setRole(userRole);
          });
        } else {
          setRole(null);
        }
      } catch (err) {
        console.error('initAuth error:', err);
        if (mounted) setLoading(false);
      }
    };

    // Safety timeout — never stay stuck loading
    const timeout = setTimeout(() => {
      if (mounted) setLoading(false);
    }, 5000);

    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;

      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);

      if (session?.user) {
        void fetchRole(session.user.id).then((userRole) => {
          if (mounted) setRole(userRole);
        });
      } else {
        setRole(null);
      }
    });

    return () => {
      mounted = false;
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    setSession(null);
    setUser(null);
    setRole(null);

    try {
      await Promise.race([
        supabase.auth.signOut({ scope: 'local' }),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    } catch (err) {
      console.error('[Auth] signOut exception:', err);
    }
  };

  return (
    <AuthContext.Provider value={{ session, user, role, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
