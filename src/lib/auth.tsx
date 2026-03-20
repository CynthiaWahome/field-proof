<<<<<<< HEAD
import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole =
  | "field_worker"
  | "admin"
  | "supervisor"
  | "manager"
  | "auditor";
=======
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export type AppRole = 'field_worker' | 'admin' | 'supervisor' | 'manager' | 'auditor';
>>>>>>> origin/dev

interface AuthContextType {
  session: Session | null;
  user: User | null;
  role: AppRole | null;
  loading: boolean;
<<<<<<< HEAD
  /** True while the role is being fetched from the DB after a verified sign-in.
   *  Consumers should treat roleLoading=true the same as loading=true so they
   *  don't flash "Account Pending" before the query returns. */
  roleLoading: boolean;
  isVerified: boolean;
=======
>>>>>>> origin/dev
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  role: null,
  loading: true,
<<<<<<< HEAD
  roleLoading: false,
  isVerified: false,
=======
>>>>>>> origin/dev
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
<<<<<<< HEAD
  const [roleLoading, setRoleLoading] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
=======
>>>>>>> origin/dev

  const fetchRole = async (userId: string): Promise<AppRole | null> => {
    try {
      const { data, error } = await supabase
<<<<<<< HEAD
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);
      if (error) {
        console.error("Error fetching role:", error);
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
      console.error("fetchRole exception:", err);
=======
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
>>>>>>> origin/dev
      return null;
    }
  };

<<<<<<< HEAD
  /**
   * Start a role fetch for the given user and track in-flight state so
   * consumers never see a momentary role=null flash between verification and
   * the query returning.
   */
  const loadRole = (userId: string, mounted: { current: boolean }) => {
    setRoleLoading(true);
    void fetchRole(userId).then((userRole) => {
      if (mounted.current) {
        setRole(userRole);
        setRoleLoading(false);
      }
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
          console.error("getSession error:", error);
        }
        if (!mounted.current) return;

        setSession(session);
        setUser(session?.user ?? null);

        // email_confirmed_at is the correct Supabase field.
        // The non-existent email_verified property always returns undefined.
        const verified = !!session?.user?.email_confirmed_at;
        setIsVerified(verified);

        setLoading(false);

        if (session?.user && verified) {
          loadRole(session.user.id, mounted);
        } else {
          setRole(null);
          setRoleLoading(false);
        }
      } catch (err) {
        console.error("initAuth error:", err);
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
=======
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
>>>>>>> origin/dev
    }, 5000);

    initAuth();

<<<<<<< HEAD
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted.current) return;

      setSession(session);
      setUser(session?.user ?? null);

      const verified = !!session?.user?.email_confirmed_at;
      setIsVerified(verified);

      setLoading(false);

      if (session?.user && verified) {
        loadRole(session.user.id, mounted);
      } else {
        setRole(null);
        setRoleLoading(false);
=======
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
>>>>>>> origin/dev
      }
    });

    return () => {
<<<<<<< HEAD
      mounted.current = false;
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
=======
      mounted = false;
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
>>>>>>> origin/dev
  }, []);

  const signOut = async () => {
    setSession(null);
    setUser(null);
    setRole(null);
<<<<<<< HEAD
    setRoleLoading(false);
    setIsVerified(false);

    try {
      await Promise.race([
        supabase.auth.signOut({ scope: "local" }),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    } catch (err) {
      console.error("[Auth] signOut exception:", err);
=======

    try {
      await Promise.race([
        supabase.auth.signOut({ scope: 'local' }),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    } catch (err) {
      console.error('[Auth] signOut exception:', err);
>>>>>>> origin/dev
    }
  };

  return (
<<<<<<< HEAD
    <AuthContext.Provider
      value={{ session, user, role, roleLoading, loading, isVerified, signOut }}
    >
=======
    <AuthContext.Provider value={{ session, user, role, loading, signOut }}>
>>>>>>> origin/dev
      {children}
    </AuthContext.Provider>
  );
}
