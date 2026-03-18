import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "@/hooks/use-online-status";

export const OfflineAlert = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="bg-destructive/10 text-destructive px-4 py-2 flex items-center justify-center gap-2 text-sm font-medium animate-in fade-in slide-in-from-top-4 duration-300">
      <WifiOff className="w-4 h-4" />
      <span>You are currently offline. Changes will be saved locally.</span>
    </div>
  );
};
