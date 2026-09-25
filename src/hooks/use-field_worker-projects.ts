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
  /**
   * Submissions recorded against this project. Not a column -- it is tallied
   * from `submissions` in loadProjects. The dashboard rendered it before it
   * existed anywhere, so the count came out blank.
   */
  submission_count: number;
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

    if (data) {
      // Tally submissions per project. Only the foreign key is selected, so
      // this stays one narrow column rather than pulling whole rows back to
      // count them.
      const { data: rows } = await supabase
        .from('submissions')
        .select('field_worker_project_id')
        .eq('field_worker_id', user.id);

      const counts = new Map<string, number>();
      for (const row of rows ?? []) {
        const key = row.field_worker_project_id;
        if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
      }

      setProjects(
        data.map((project) => ({
          ...project,
          is_active: project.is_active ?? false,
          submission_count: counts.get(project.id) ?? 0,
        })),
      );
    }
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
        // Atomic insert + activate
        const { data: newProj, error: insertError } = await supabase
          .from('field_worker_projects')
          .insert({ ...payload, field_worker_id: user.id, is_active: false } as any)
          .select('id')
          .single();
        
        if (insertError) throw insertError;

        const { error: activateError } = await supabase.rpc('activate_project', {
          _project_id: newProj.id
        });
        
        if (activateError) throw activateError;
        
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

  const [toggling, setToggling] = useState(false);

  const toggleActive = async (project: FieldWorkerProject): Promise<void> => {
    if (toggling || !user) return;
    setToggling(true);

    try {
      const wantActive = !project.is_active;

      if (wantActive) {
        // Find the currently active project so we can tell the user which one was paused
        const currentlyActive = projects.find((p) => p.is_active && p.id !== project.id);

        // Atomic activation via RPC
        const { error } = await supabase.rpc('activate_project', { 
          _project_id: project.id
        });
        if (error) throw error;

        if (currentlyActive) {
          toast.success(`"${currentlyActive.name}" paused. "${project.name}" is now active.`);
        } else {
          toast.success(`"${project.name}" is now active.`);
        }
      } else {
        // Simply pause this project
        const { error } = await supabase
          .from('field_worker_projects')
          .update({ is_active: false } as any)
          .eq('id', project.id);
        if (error) throw error;
        toast.success(`"${project.name}" paused.`);
      }

      await loadProjects();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update project');
      await loadProjects(); // Reload to reset UI to actual DB state
    } finally {
      setToggling(false);
    }
  };

  return {
    projects, loading, saving, deleting, toggling, formErrors, setFormErrors,
    loadProjects, saveProject, deleteProject, toggleActive,
  };
}
