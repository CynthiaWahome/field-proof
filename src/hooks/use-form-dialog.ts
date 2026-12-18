import { useState, useCallback } from 'react';

/**
 * Generic hook for managing a form dialog's open/close state
 * and an optional editing entity.
 */
export function useFormDialog<T = unknown>() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<T | null>(null);

  const openNew = useCallback(() => {
    setEditing(null);
    setOpen(true);
  }, []);

  const openEdit = useCallback((item: T) => {
    setEditing(item);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setEditing(null);
  }, []);

  const isEditing = editing !== null;

  return { open, setOpen, editing, isEditing, openNew, openEdit, close };
}
