import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface MutationOptions {
  successMessage?: string;
  errorMessage?: string;
  onSuccess?: () => void | Promise<void>;
}

/**
 * Generic hook for Supabase insert/update/delete operations.
 * Handles loading state, error handling, and toast notifications.
 */
export function useSupabaseMutation() {
  const [saving, setSaving] = useState(false);

  const mutate = useCallback(
    async (
      action: () => Promise<{ error: any }>,
      options: MutationOptions = {}
    ) => {
      const {
        successMessage = 'Saved!',
        errorMessage = 'Something went wrong',
        onSuccess,
      } = options;

      setSaving(true);
      try {
        const { error } = await action();
        if (error) throw error;
        toast.success(successMessage);
        await onSuccess?.();
        return true;
      } catch (err: any) {
        toast.error(err.message || errorMessage);
        return false;
      } finally {
        setSaving(false);
      }
    },
    []
  );

  return { saving, mutate };
}

/**
 * Shorthand helpers that return the Supabase promise for common operations.
 */
export const crud = {
  insert: (table: string, data: Record<string, any>) =>
    supabase.from(table as any).insert(data as any),

  update: (table: string, data: Record<string, any>, id: string) =>
    (supabase.from(table as any).update(data as any) as any).eq('id', id),

  remove: (table: string, id: string) =>
    (supabase.from(table as any).delete() as any).eq('id', id),
};
