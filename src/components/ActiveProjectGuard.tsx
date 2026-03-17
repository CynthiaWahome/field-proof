import { Navigate } from 'react-router-dom';
import { useActiveProject } from '@/hooks/use-active-project';
import { Loader2, FolderOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';

interface Props {
  children: React.ReactNode;
}

const ActiveProjectGuard = ({ children }: Props) => {
  const { project, loading, hasActiveProject } = useActiveProject();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!hasActiveProject) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
        <div className="p-4 rounded-full bg-muted">
          <FolderOpen className="w-10 h-10 text-muted-foreground" />
        </div>
        <div>
          <h2 className="text-lg font-semibold">No Active Project</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-xs">
            You need to create and select a project before you can access this section.
          </p>
        </div>
        <Button onClick={() => navigate('/field_worker')}>
          Go to Projects
        </Button>
      </div>
    );
  }

  return <>{children}</>;
};

export default ActiveProjectGuard;
