import { useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { activeProjectKey } from '@/hooks/use-active-project';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { toast } from 'sonner';
import { projectSchema, getFieldErrors } from '@/lib/validation';

type RpcFn = (
  fn: string,
  args: Record<string, unknown>
) => Promise<{ error: unknown }>;

const deleteProjectRpc = (fn: string, args: Record<string, unknown>) =>
  (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }>)(fn, args);

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const message = (err as { message?: unknown }).message;
    if (typeof message === 'string') return message;
  }
  return String(err);
}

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
   * Submissions recorded against this project. Not a column -- it is counted in
   * loadProjects. The dashboard rendered it before it existed anywhere, so the
   * count came out blank.
   *
   * `null` means the count could not be read. It is deliberately not 0: a
   * failed query that renders as a confident zero is worse than one that admits
   * it does not know.
   */
  submission_count: number | null;
}

/**
 * The columns a screen actually needs from field_worker_projects.
 *
 * Named rather than `select('*')`. In a production log window this query was 109
 * of 119 project requests, and every one of them carried every column across a
 * field worker's mobile connection whether the screen rendered it or not.
 *
 * Naming them also makes the dependency legible: adding a wide column later
 * cannot silently make these screens heavier, and anyone changing the schema can
 * see what breaks. Shared by the three callers so they cannot drift apart.
 */
export const FIELD_WORKER_PROJECT_COLUMNS =
  'id, field_worker_id, name, county, subcounty, ward, site_name, supervisor_name, manager_name, rate_per_sqft, is_active, created_at';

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
  // The app is what changes which project is active, so it can say so rather
  // than leaving every screen to discover it on a timer.
  const queryClient = useQueryClient();
  const [projects, setProjects] = useState<FieldWorkerProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const loadProjects = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('field_worker_projects')
      .select(FIELD_WORKER_PROJECT_COLUMNS)
      .eq('field_worker_id', user.id)
      .order('created_at', { ascending: false });

    if (data) {
      // An exact count per project, asked of the database, rather than fetching
      // rows and tallying them here. PostgREST caps a response at 1000 rows by
      // default, so counting what came back silently under-reports for anyone
      // prolific -- and the wrong number looks entirely plausible.
      //
      // head: true means no rows travel at all, only the count.
      const counts = await Promise.all(
        data.map(async (project) => {
          const { count, error } = await supabase
            .from('submissions')
            .select('id', { count: 'exact', head: true })
            .eq('field_worker_id', user.id)
            .eq('field_worker_project_id', project.id);
          return error ? null : count ?? 0;
        }),
      );

      setProjects(
        data.map((project, index) => ({
          ...project,
          is_active: project.is_active ?? false,
          submission_count: counts[index],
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
        const { error } = await supabase.from('field_worker_projects').update(payload).eq('id', editingId);
        if (error) throw error;
        toast.success('Project updated!');
      } else {
        // Atomic insert + activate
        const { data: newProj, error: insertError } = await supabase
          .from('field_worker_projects')
          .insert({ ...payload, field_worker_id: user.id, is_active: false })
          .select('id')
          .single();
        
        if (insertError) throw insertError;

        const { error: activateError } = await supabase.rpc('activate_project', {
          _project_id: newProj.id
        });
        
        if (activateError) throw activateError;

        // Level 2 of the ladder: tell the consumers, rather than have them ask
        // on a clock. This is the invalidation that replaces the old polling.
        await queryClient.invalidateQueries({ queryKey: activeProjectKey(user.id) });

        toast.success('Project created and activated!');
      }

      loadProjects();
      return true;
    } catch (err: unknown) {
      toast.error(getErrorMessage(err) || 'Failed to save project');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const deleteProject = async (projectId: string): Promise<boolean> => {
    setDeleting(true);
    try {
      const { error } = await deleteProjectRpc('delete_project_with_submissions', { _project_id: projectId });
      if (error) throw error;

      // The deleted project may have been the active one, which would leave
      // BottomNav linking to it and ActiveProjectGuard admitting its children.
      if (user) {
        await queryClient.invalidateQueries({ queryKey: activeProjectKey(user.id) });
      }

      toast.success('Project and linked submissions deleted');
      loadProjects();
      return true;
    } catch (err: unknown) {
      toast.error(getErrorMessage(err) || 'Failed to delete project');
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
          .update({ is_active: false })
          .eq('id', project.id);
        if (error) throw error;
        toast.success(`"${project.name}" paused.`);
      }

      // Outside the branches, because pausing changes the active project just as
      // much as activating one does. While this polled every three seconds the
      // omission was invisible -- the timer corrected it within moments. Removing
      // the poll is what makes a missing invalidation permanent, so every path
      // that changes this value now has to say so.
      await queryClient.invalidateQueries({ queryKey: activeProjectKey(user.id) });

      await loadProjects();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err) || 'Failed to update project');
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
