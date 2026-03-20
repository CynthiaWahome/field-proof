<<<<<<< HEAD
import { useEffect, useState, useRef } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Shield, CheckCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";

function detectVerificationCallback(): boolean {
  const hashParams = new URLSearchParams(window.location.hash.substring(1));
  if (hashParams.get("type") === "signup" && !!hashParams.get("access_token")) {
    return true;
  }
  const searchParams = new URLSearchParams(window.location.search);
  if (
    searchParams.get("type") === "signup" &&
    !!searchParams.get("token_hash")
  ) {
    return true;
  }
  return false;
}

const RoleRouter = () => {
  const { role, loading, roleLoading, session, isVerified } = useAuth();
  const navigate = useNavigate();
  const [isVerifyFlow] = useState<boolean>(detectVerificationCallback);
  const [verifying, setVerifying] = useState<boolean>(isVerifyFlow);
  const [emailJustVerified, setEmailJustVerified] = useState<boolean>(false);
  const successShown = useRef(false);

  const showSuccess = () => {
    if (successShown.current) return;
    successShown.current = true;
    setEmailJustVerified(true);
    setVerifying(false);
  };

  useEffect(() => {
    if (!isVerifyFlow) return;

    const hashParams = new URLSearchParams(window.location.hash.substring(1));
    const accessToken = hashParams.get("access_token");
    const refreshToken = hashParams.get("refresh_token");
    const type = hashParams.get("type");

    if (accessToken && refreshToken && type === "signup") {
      window.location.hash = "";
      supabase.auth
        .setSession({ access_token: accessToken, refresh_token: refreshToken })
        .then(({ error }) => {
          if (error) {
            console.error("[RoleRouter] setSession error:", error);
            setVerifying(false);
            navigate("/login");
          }
        })
        .catch((err) => {
          console.error("[RoleRouter] setSession threw:", err);
          setVerifying(false);
          navigate("/login");
        });
    }
  }, []);

  useEffect(() => {
    if (!isVerifyFlow) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, authSession) => {
      if (event === "SIGNED_IN" && authSession?.user?.email_confirmed_at) {
        showSuccess();
      }
    });

    const timeout = setTimeout(() => {
      if (!successShown.current) {
        console.warn("[RoleRouter] Verification timed out — falling through.");
        setVerifying(false);
      }
    }, 15_000);

    return () => {
      subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  // Effect 3 — Fallback: if Supabase resolved the session BEFORE Effect 2's
  // listener was attached (very fast network / cached token), the SIGNED_IN
  // event will already be in the auth context when loading flips to false.
  // We only call showSuccess here — we deliberately do NOT call
  // setVerifying(false) when session is null, because Effect 1 may still be
  // waiting for setSession() to resolve.  The 15 s timeout in Effect 2 and
  // Effect 1's own error handler are the safety nets for the stuck case.
  useEffect(() => {
    if (!isVerifyFlow || loading) return;

    if (session?.user?.email_confirmed_at) {
      showSuccess();
    }
  }, [isVerifyFlow, loading, session]);

  if (loading || verifying || roleLoading) {
=======
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { Shield } from 'lucide-react';

const RoleRouter = () => {
  const { role, loading, session } = useAuth();

  if (loading) {
>>>>>>> origin/dev
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mx-auto animate-pulse">
            <Shield className="w-6 h-6 text-primary-foreground" />
          </div>
<<<<<<< HEAD
          <p className="text-muted-foreground">
            {isVerifyFlow
              ? "Verifying your email…"
              : roleLoading
                ? "Loading your account…"
                : "Loading…"}
          </p>
=======
          <p className="text-muted-foreground">Loading...</p>
>>>>>>> origin/dev
        </div>
      </div>
    );
  }

<<<<<<< HEAD
  if (emailJustVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-primary px-4">
        <Card className="w-full max-w-sm border-0 shadow-2xl animate-in fade-in zoom-in duration-300">
          <CardHeader className="text-center space-y-3 pb-2">
            <div className="mx-auto w-16 h-16 bg-green-50 text-green-600 rounded-full flex items-center justify-center shadow-inner">
              <CheckCircle className="w-8 h-8" />
            </div>
            <CardTitle className="text-2xl font-bold text-slate-900">
              Email Verified!
            </CardTitle>
            <CardDescription className="text-base text-slate-600">
              Your email has been confirmed. You can now sign in.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              className="w-full h-12 text-base font-semibold"
              onClick={() => navigate("/login")}
            >
              Go to Login
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

=======
>>>>>>> origin/dev
  if (!session) {
    return <Navigate to="/login" replace />;
  }

<<<<<<< HEAD
  if (!isVerified) {
    return <Navigate to="/check-email" replace />;
  }

  // FIXED: If no role, show a message instead of redirecting to /field_worker
  if (!role) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-primary px-4">
        <Card className="w-full max-w-sm border-0 shadow-2xl animate-in fade-in zoom-in duration-300">
          <CardHeader className="text-center space-y-3 pb-2">
            <div className="mx-auto w-16 h-16 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center shadow-inner">
              <AlertCircle className="w-8 h-8" />
            </div>
            <CardTitle className="text-2xl font-bold text-slate-900">
              Account Pending
            </CardTitle>
            <CardDescription className="text-base text-slate-600">
              Your account is verified but no role has been assigned yet. Please
              contact your administrator.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              className="w-full h-12 text-base font-semibold"
              onClick={() => {
                supabase.auth.signOut();
                navigate("/login");
              }}
            >
              Sign Out
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (
    role === "admin" ||
    role === "supervisor" ||
    role === "manager" ||
    role === "auditor"
  ) {
=======
  // MVP: default authenticated users to field_worker flow
  if (!role || role === 'field_worker') {
    return <Navigate to="/field_worker" replace />;
  }

  if (role === 'admin' || role === 'supervisor' || role === 'manager' || role === 'auditor') {
>>>>>>> origin/dev
    return <Navigate to="/dashboard" replace />;
  }

  return <Navigate to="/field_worker" replace />;
};

export default RoleRouter;
<<<<<<< HEAD
=======

>>>>>>> origin/dev
