import { Navigate } from 'react-router-dom';
import { useAuth, AppRole } from '@/lib/auth';
import { Shield } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: AppRole[];
}

const ProtectedRoute = ({ children, allowedRoles }: ProtectedRouteProps) => {
  const { session, role, loading } = useAuth();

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

  // Wait for role to resolve before checking access when allowedRoles is specified
  if (allowedRoles && !role) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center animate-pulse">
          <Shield className="w-5 h-5 text-primary-foreground" />
        </div>
      </div>
    );
  }

  if (allowedRoles && role && !allowedRoles.includes(role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
