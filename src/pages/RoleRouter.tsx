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

  // MVP: default authenticated users to painter flow
  if (!role || role === 'painter') {
    return <Navigate to="/painter" replace />;
  }

  if (role === 'admin' || role === 'se' || role === 'zsm' || role === 'auditor') {
    return <Navigate to="/dashboard" replace />;
  }

  return <Navigate to="/painter" replace />;
};

export default RoleRouter;

