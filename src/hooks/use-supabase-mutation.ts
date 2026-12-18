import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { Database, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';

interface MutationOptions {
  successMessage?: string;
  errorMessage?: string;
  onSuccess?: () => void | Promise<void>;
}

type SupabaseAction = () => PromiseLike<{ error: unknown }>;

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const message = (err as { message?: unknown }).message;
    if (typeof message === 'string') return message;
  }
  return String(err);
}

/**
 * Generic hook for Supabase insert/update/delete operations.
 * Handles loading state, error handling, and toast notifications.
 */
export function useSupabaseMutation() {
  const [saving, setSaving] = useState(false);

  const mutate = useCallback(
    async (action: SupabaseAction, options: MutationOptions = {}) => {
      const {
        successMessage = 'Saved!',
        errorMessage: fallbackErrorMessage = 'Something went wrong',
        onSuccess,
      } = options;

      setSaving(true);
      try {
        const { error } = await action();
        if (error) throw error;
        toast.success(successMessage);
        await onSuccess?.();
        return true;
      } catch (err: unknown) {
        toast.error(getErrorMessage(err) || fallbackErrorMessage);
        return false;
      } finally {
        setSaving(false);
      }
    },
    []
  );

  return { saving, mutate };
}

type TableName = keyof Database['public']['Tables'];

/**
 * Shorthand helpers that return the Supabase promise for common operations.
 */
export const crud = {
  insert: (table: TableName, data: Record<string, unknown>) =>
    supabase.from(table).insert(data as TablesInsert<TableName>),

  update: (table: TableName, data: Record<string, unknown>, id: string) =>
    supabase.from(table).update(data as TablesUpdate<TableName>).eq('id', id),

  remove: (table: TableName, id: string) =>
    supabase.from(table).delete().eq('id', id),
};