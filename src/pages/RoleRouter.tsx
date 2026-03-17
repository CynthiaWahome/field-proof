import { Navigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { Shield } from 'lucide-react';

const RoleRouter = () => {
  const { role, loading, session } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mx-auto animate-pulse">
            <Shield className="w-6 h-6 text-primary-foreground" />
          </div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  // MVP: default authenticated users to field_worker flow
  if (!role || role === 'field_worker') {
    return <Navigate to="/field_worker" replace />;
  }

  if (role === 'admin' || role === 'supervisor' || role === 'manager' || role === 'auditor') {
    return <Navigate to="/dashboard" replace />;
  }

  return <Navigate to="/field_worker" replace />;
};

export default RoleRouter;

