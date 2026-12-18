import { useState, useCallback } from "react";
import { syncAllPending } from "@/lib/sync";
import { toast } from "sonner";
import { logger } from '@/lib/logger';

export const useSync = () => {
  const [isSyncing, setIsSyncing] = useState(false);

  const performSync = useCallback(async () => {
    setIsSyncing(true);
    try {
      await syncAllPending({ includeFailed: true });
      toast.success("Synchronization complete");
    } catch (error: unknown) {
      logger.error('sync.run_failed', { error });
      toast.error("Sync failed: " + (error instanceof Error ? error.message : String(error)));
    } finally {
      setIsSyncing(false);
    }
  }, []);

  return { isSyncing, performSync };
};
