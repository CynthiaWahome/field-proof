import { Navigate } from 'react-router-dom';
import { useAuth, AppRole } from '@/lib/auth';
import { Shield } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: AppRole[];
}

const ProtectedRoute = ({ children, allowedRoles }: ProtectedRouteProps) => {
  const { session, role, roleLoading, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center animate-pulse">
          <Shield className="w-5 h-5 text-primary-foreground" />
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  // Spin only while the lookup is genuinely in flight. This used to key off
  // `!role` alone, so a lookup that finished without finding one -- which is what
  // a timed-out query returns -- left every role-gated route spinning forever.
  if (allowedRoles && roleLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center animate-pulse">
          <Shield className="w-5 h-5 text-primary-foreground" />
        </div>
      </div>
    );
  }

  // Resolved, and there is no role. Not a reason to hang, and not a reason to
  // grant access: say so and offer a way out.
  if (allowedRoles && !role) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background px-6 text-center">
        <Shield className="w-8 h-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          We could not confirm your role. Check your connection and try again.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="text-sm font-medium underline underline-offset-4"
        >
          Retry
        </button>
      </div>
    );
  }

  if (allowedRoles && role && !allowedRoles.includes(role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
