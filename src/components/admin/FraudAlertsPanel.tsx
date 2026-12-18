import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertTriangle, ImageOff, MapPinOff, Ruler, Check, RotateCcw, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { FRAUD_TYPES as FRAUD_CONSTANTS } from '@/lib/constants';

interface FraudFlag {
  id: string;
  submission_id: string;
  fraud_type: string;
  reason: string;
  created_at: string;
  resolved_at: string | null;
  resolution: string | null;
  shop_name?: string;
  field_worker_name?: string;
}

const FRAUD_TYPES = [
  { key: FRAUD_CONSTANTS.DUPLICATE_IMAGE, label: 'Duplicate Image', icon: ImageOff, color: 'text-destructive' },
  { key: FRAUD_CONSTANTS.GPS_MISMATCH, label: 'GPS Mismatch', icon: MapPinOff, color: 'text-[hsl(var(--warning))]' },
  { key: FRAUD_CONSTANTS.OUTLIER_DIMENSIONS, label: 'Outlier Dimensions', icon: Ruler, color: 'text-primary' },
  { key: FRAUD_CONSTANTS.MANUAL, label: 'Manual Flag', icon: AlertTriangle, color: 'text-muted-foreground' },
];

const FraudAlertsPanel = () => {
  const { user } = useAuth();
  const [flags, setFlags] = useState<FraudFlag[]>([]);
  const [loading, setLoading] = useState(true);
  const [resolveDialog, setResolveDialog] = useState<FraudFlag | null>(null);
  const [resolveAction, setResolveAction] = useState<'dismiss' | 'resubmit'>('dismiss');
  const [resolveReason, setResolveReason] = useState('');
  const [resolving, setResolving] = useState(false);

  const fetchFlags = async () => {
    const { data } = await supabase
      .from('report_flags')
      .select('id, submission_id, fraud_type, reason, created_at, resolved_at, resolution')
      .is('resolved_at', null)
      .order('created_at', { ascending: false })
      .limit(50);

    if (!data?.length) {
      setFlags([]);
      setLoading(false);
      return;
    }

    // Enrich with submission + field_worker info
    const subIds = [...new Set(data.map((f) => f.submission_id))];
    const { data: subs } = await supabase
      .from('submissions')
      .select('id, shop_name, field_worker_id')
      .in('id', subIds);

    const field_workerIds = [...new Set(subs?.map((s) => s.field_worker_id) || [])];
    const { data: profiles } = await supabase
      .from('profiles')
      .select('user_id, full_name')
      .in('user_id', field_workerIds);

    const subMap = new Map(subs?.map((s) => [s.id, s]) || []);
    const profileMap = new Map(profiles?.map((p) => [p.user_id, p.full_name]) || []);

    const enriched: FraudFlag[] = data.map((f) => {
      const sub = subMap.get(f.submission_id);
      return {
        ...f,
        fraud_type: f.fraud_type || 'manual',
        shop_name: sub?.shop_name || '—',
        field_worker_name: sub ? profileMap.get(sub.field_worker_id) || 'Unknown' : '—',
      };
    });

    setFlags(enriched);
    setLoading(false);
  };

  useEffect(() => { fetchFlags(); }, []);

  const handleResolve = async () => {
    if (!resolveDialog || !user) return;
    setResolving(true);

    try {
      const { error } = await supabase
        .from('report_flags')
        .update({
          resolved_at: new Date().toISOString(),
          resolution: `${resolveAction}: ${resolveReason}`,
          resolved_by: user.id,
        })
        .eq('id', resolveDialog.id);

      if (error) throw error;

      // If resubmit, reset submission status back to draft
      if (resolveAction === 'resubmit') {
        await supabase
          .from('submissions')
          .update({ status: 'draft' })
          .eq('id', resolveDialog.submission_id);
      }

      toast.success(resolveAction === 'dismiss' ? 'Flag dismissed' : 'Resubmission requested');
      setResolveDialog(null);
      setResolveReason('');
      fetchFlags();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setResolving(false);
    }
  };

  const groupedFlags = FRAUD_TYPES.map((type) => ({
    ...type,
    items: flags.filter((f) => f.fraud_type === type.key),
  })).filter((g) => g.items.length > 0);

  if (loading) {
    return (
      <div className="bg-card rounded-xl border p-6">
        <h2 className="text-lg font-semibold mb-4">Fraud Alerts</h2>
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="bg-card rounded-xl border">
        <div className="p-4 border-b flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Fraud Alerts</h2>
            <p className="text-sm text-muted-foreground">{flags.length} open flags</p>
          </div>
          <Badge variant={flags.length > 0 ? 'destructive' : 'secondary'}>
            {flags.length}
          </Badge>
        </div>

        {flags.length === 0 ? (
          <p className="text-muted-foreground text-center py-8 text-sm">No open fraud alerts 🎉</p>
        ) : (
          <div className="divide-y">
            {groupedFlags.map((group) => (
              <div key={group.key} className="p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <group.icon className={`w-4 h-4 ${group.color}`} />
                  <span className="text-sm font-semibold">{group.label}</span>
                  <Badge variant="secondary" className="text-[10px]">{group.items.length}</Badge>
                </div>
                <div className="space-y-2">
                  {group.items.map((flag) => (
                    <div
                      key={flag.id}
                      className="bg-muted rounded-lg p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{flag.shop_name}</p>
                          <p className="text-xs text-muted-foreground">{flag.field_worker_name}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{flag.reason}</p>
                        </div>
                        <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                          {new Date(flag.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 h-8 text-xs"
                          onClick={() => {
                            setResolveAction('dismiss');
                            setResolveDialog(flag);
                          }}
                        >
                          <Check className="w-3 h-3 mr-1" /> Dismiss
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          className="flex-1 h-8 text-xs"
                          onClick={() => {
                            setResolveAction('resubmit');
                            setResolveDialog(flag);
                          }}
                        >
                          <RotateCcw className="w-3 h-3 mr-1" /> Resubmit
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Resolution Dialog */}
      <Dialog open={!!resolveDialog} onOpenChange={(open) => !open && setResolveDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {resolveAction === 'dismiss' ? 'Dismiss Flag' : 'Request Resubmission'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="bg-muted rounded-lg p-3 text-sm">
              <p><span className="font-medium">Shop:</span> {resolveDialog?.shop_name}</p>
              <p><span className="font-medium">FieldWorker:</span> {resolveDialog?.field_worker_name}</p>
              <p><span className="font-medium">Reason:</span> {resolveDialog?.reason}</p>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">
                {resolveAction === 'dismiss' ? 'Dismissal note' : 'Reason for resubmission'} *
              </label>
              <Input
                value={resolveReason}
                onChange={(e) => setResolveReason(e.target.value)}
                placeholder={
                  resolveAction === 'dismiss'
                    ? 'e.g. Verified manually, no issue'
                    : 'e.g. Photo is blurry, retake needed'
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveDialog(null)}>Cancel</Button>
            <Button
              variant={resolveAction === 'dismiss' ? 'default' : 'destructive'}
              onClick={handleResolve}
              disabled={!resolveReason.trim() || resolving}
            >
              {resolving ? <Loader2 className="w-4 h-4 animate-spin" /> : resolveAction === 'dismiss' ? 'Dismiss' : 'Request Resubmission'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default FraudAlertsPanel;
