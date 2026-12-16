import { useEffect, useState, useCallback } from 'react';
import { Wifi, WifiOff, CloudUpload, AlertTriangle, Loader2 } from 'lucide-react';
import { getSyncStatus, getPendingStats, syncAllPending, onSyncChange } from '@/lib/sync';
import { useAuth } from '@/lib/auth';

const SyncBadge = () => {
  const { user } = useAuth();
  const [online, setOnline] = useState(navigator.onLine);
  const [status, setStatus] = useState({ queued: 0, syncing: 0, synced: 0, failed: 0, isSyncing: false });
  const [stats, setStats] = useState({ count: 0, mb: '0.0' });

  const refresh = useCallback(() => {
    if (!user) {
      setStatus({ queued: 0, syncing: 0, synced: 0, failed: 0, isSyncing: false });
      setStats({ count: 0, mb: '0.0' });
      return;
    }
    getSyncStatus(user.id).then(setStatus);
    getPendingStats(user.id).then(setStats);
  }, [user]);

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);

    refresh();
    const interval = setInterval(refresh, 3000);
    const unsub = onSyncChange(refresh);

    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      clearInterval(interval);
      unsub();
    };
  }, [refresh]);

  const pending = status.queued + status.failed;

  // Determine icon + label + color based on state
  const icon = !online
    ? <WifiOff className="w-4 h-4 text-destructive" />
    : status.isSyncing
    ? <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
    : status.failed > 0
    ? <AlertTriangle className="w-4 h-4 text-destructive" />
    : pending > 0
    ? <CloudUpload className="w-4 h-4 text-yellow-500" />
    : <Wifi className="w-4 h-4 text-[hsl(var(--success))]" />;

  const label = !online
    ? 'Offline'
    : status.isSyncing
    ? 'Syncing…'
    : status.failed > 0
    ? `${status.failed} failed`
    : pending > 0
    ? `${pending} queued · ${stats.mb}MB`
    : null; // online + synced = icon only

  return (
    <button
      type="button"
      onClick={() => online && syncAllPending({ includeFailed: true })}
      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
      title={label ?? 'All synced'}
    >
      {icon}
      {label && <span className="hidden sm:inline font-medium">{label}</span>}
    </button>
  );
};

export default SyncBadge;
