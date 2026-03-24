import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';

export interface ActiveProject {
  id: string;
  name: string;
  is_active: boolean;
}

export function useActiveProject() {
  const { user } = useAuth();
  const [project, setProject] = useState<ActiveProject | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchActiveProject = () => {
    if (!user) { setLoading(false); return; }

    supabase
      .from('field_worker_projects')
      .select('id, name, is_active')
      .eq('field_worker_id', user.id)
      .filter('is_active', 'eq', true)
      .maybeSingle()
      .then(({ data }) => {
        setProject(data as ActiveProject | null);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchActiveProject();
    const interval = setInterval(fetchActiveProject, 3000);
    return () => clearInterval(interval);
  }, [user]);

  return { project, loading, hasActiveProject: !!project };
}
