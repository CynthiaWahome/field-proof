import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { toast } from 'sonner';
import { projectSchema, getFieldErrors } from '@/lib/validation';


export interface FieldWorkerProject {
  id: string;
  name: string;
  county: string;
  subcounty: string | null;
  ward: string | null;
  site_name: string | null;
  supervisor_name: string | null;
  manager_name: string | null;
  is_active: boolean;
  created_at: string;
  rate_per_sqft: number | null;
}

export const emptyForm = {
  name: '',
  county: '',
  subcounty: '',
  ward: '',
  siteName: '',
  supervisorName: '',
  managerName: '',
};

export type ProjectForm = typeof emptyForm;

export function useFieldWorkerProjects() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<FieldWorkerProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const loadProjects = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('field_worker_projects')
      .select('*')
      .eq('field_worker_id', user.id)
      .order('created_at', { ascending: false });
    if (data) setProjects(data as any);
    setLoading(false);
  }, [user]);

  const saveProject = async (form: ProjectForm, editingId: string | null): Promise<boolean> => {
    if (!user) return false;

    const result = projectSchema.safeParse(form);
    if (!result.success) {
      setFormErrors(getFieldErrors(result));
      toast.error('Please fix validation errors');
      return false;
    }
    setFormErrors({});
    setSaving(true);

    try {
      const payload = {
        name: result.data.name,
        county: result.data.county,
        subcounty: result.data.subcounty || null,
        ward: result.data.ward || null,
        site_name: result.data.siteName || null,
        supervisor_name: result.data.supervisorName || null,
        manager_name: result.data.managerName || null,
      };

      if (editingId) {
        const { error } = await supabase.from('field_worker_projects').update(payload as any).eq('id', editingId);
        if (error) throw error;
        toast.success('Project updated!');
      } else {
        // Automatically deactivate previous projects so maybeSingle() doesn't crash on multiple active projects
        await supabase.from('field_worker_projects').update({ is_active: false } as any).eq('field_worker_id', user.id);
        const { error } = await supabase.from('field_worker_projects').insert({ ...payload, field_worker_id: user.id, is_active: true } as any);
        if (error) throw error;
        toast.success('Project created and activated!');
      }

      loadProjects();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Failed to save project');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const deleteProject = async (projectId: string): Promise<boolean> => {
    setDeleting(true);
    try {
      const { error } = await supabase.rpc('delete_project_with_submissions' as any, { _project_id: projectId } as any);
      if (error) throw error;
      toast.success('Project and linked submissions deleted');
      loadProjects();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete project');
      return false;
    } finally {
      setDeleting(false);
    }
  };

  const toggleActive = async (project: FieldWorkerProject): Promise<void> => {
    try {
      if (!project.is_active && user) {
        await supabase.from('field_worker_projects').update({ is_active: false } as any).eq('field_worker_id', user.id);
      }
      const { error } = await supabase.from('field_worker_projects').update({ is_active: !project.is_active } as any).eq('id', project.id);
      if (error) throw error;
      toast.success(project.is_active ? 'Project paused' : 'Project is now active');
      loadProjects();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update project');
    }
  };

  return {
    projects, loading, saving, deleting, formErrors, setFormErrors,
    loadProjects, saveProject, deleteProject, toggleActive,
  };
}
