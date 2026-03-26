import { useState, useCallback } from "react";
import { syncAllPending } from "@/lib/sync";
import { toast } from "sonner";

export const useSync = () => {
  const [isSyncing, setIsSyncing] = useState(false);

  const performSync = useCallback(async () => {
    setIsSyncing(true);
    try {
      await syncAllPending({ includeFailed: true });
      toast.success("Synchronization complete");
    } catch (error: any) {
      console.error("Sync failed:", error);
      toast.error("Sync failed: " + error.message);
    } finally {
      setIsSyncing(false);
    }
  }, []);

  return { isSyncing, performSync };
};
