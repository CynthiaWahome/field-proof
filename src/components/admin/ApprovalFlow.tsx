import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables, TablesUpdate } from '@/integrations/supabase/types';
import { useAuth } from '@/lib/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Check, X, FileText, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import SignatureCanvas from '@/components/SignatureCanvas';
import { withResolvedPhotos } from '@/lib/photo-urls';
import { uploadPhoto } from '@/lib/sync';

interface Props {
  pendingStatus: string;
  approvedStatus: string;
  signatureField: 'supervisor_signed_url' | 'manager_signed_url';
  roleLabel: string;
  lockOnApprove?: boolean;
}

interface ReportAllocation {
  id: string;
  field_worker_id: string;
  regions: { name: string } | null;
}

interface WeeklyReport {
  id: string;
  allocation_id: string | null;
  week_start: string;
  week_end: string | null;
  total_sq_feet: number | null;
  status: string | null;
  allocations: ReportAllocation | null;
}

type SubmissionRow = Tables<'submissions'>;

const ApprovalFlow = ({ pendingStatus, approvedStatus, signatureField, roleLabel, lockOnApprove }: Props) => {
  const { user } = useAuth();
  const [reports, setReports] = useState<WeeklyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);

  // Approve state
  const [signingReport, setSigningReport] = useState<WeeklyReport | null>(null);
  const [saving, setSaving] = useState(false);

  // Reject state
  const [rejectReport, setRejectReport] = useState<WeeklyReport | null>(null);
  const [rejectComment, setRejectComment] = useState('');
  const [rejecting, setRejecting] = useState(false);

  const fetchReports = useCallback(async () => {
    const { data } = await supabase
      .from('weekly_reports')
      .select('*, allocations(id, field_worker_id, regions(name))')
      .eq('status', pendingStatus)
      .order('week_start', { ascending: false });
    setReports(
      (data || []).map((r) => ({
        id: r.id,
        allocation_id: r.allocation_id,
        week_start: r.week_start,
        week_end: r.week_end,
        total_sq_feet: r.total_sq_feet,
        status: r.status,
        allocations: r.allocations
          ? {
              id: r.allocations.id,
              field_worker_id: r.allocations.field_worker_id,
              regions: (r.allocations.regions as unknown as { name: string } | null),
            }
          : null,
      }))
    );
    setLoading(false);
  }, [pendingStatus]);

  useEffect(() => { fetchReports(); }, [fetchReports]);

  const toggleExpand = async (report: WeeklyReport) => {
    if (expandedId === report.id) {
      setExpandedId(null);
      setSubmissions([]);
      return;
    }
    setExpandedId(report.id);
    setLoadingSubs(true);

    const { data } = await supabase
      .from('submissions')
      .select('*')
      .eq('allocation_id', report.allocation_id)
      .gte('captured_at', report.week_start)
      .lte('captured_at', report.week_end + 'T23:59:59')
      .order('entry_number', { ascending: true });

    setSubmissions(await withResolvedPhotos(data || []));
    setLoadingSubs(false);
  };

  // Get field_worker name for a report
  const [field_workerNames, setFieldWorkerNames] = useState<Record<string, string>>({});
  useEffect(() => {
    const pIds = [...new Set(reports.map((r) => r.allocations?.field_worker_id).filter(Boolean))];
    if (!pIds.length) return;
    supabase
      .from('profiles')
      .select('user_id, full_name')
      .in('user_id', pIds)
      .then(({ data }) => {
        const map: Record<string, string> = {};
        data?.forEach((p) => { map[p.user_id] = p.full_name; });
        setFieldWorkerNames(map);
      });
  }, [reports]);

  const handleApprove = async (signatureDataUrl: string) => {
    if (!signingReport || !user) return;
    setSaving(true);

    try {
      // Upload the signature through the same Edge Function the field app
      // uses. A signature is part of the approval record -- it deserves the
      // same server-computed hash as any other evidence, and since the bucket
      // is private (20240325000009) there is no direct write path left anyway.
      //
      // What gets stored is the storage path, not a URL. Signed URLs expire,
      // so persisting one would leave a dead link on the report.
      const blob = await (await fetch(signatureDataUrl)).blob();
      const { path: signatureUrl } = await uploadPhoto(blob, `signature_${roleLabel}.png`);

      // Update report
      const updateData: TablesUpdate<'weekly_reports'> =
        signatureField === 'supervisor_signed_url'
          ? { status: approvedStatus, supervisor_signed_url: signatureUrl }
          : { status: approvedStatus, manager_signed_url: signatureUrl };

      const { error } = await supabase
        .from('weekly_reports')
        .update(updateData)
        .eq('id', signingReport.id);

      if (error) throw error;

      // If Manager: lock all submissions
      if (lockOnApprove) {
        await supabase
          .from('submissions')
          .update({ status: 'locked' })
          .eq('allocation_id', signingReport.allocation_id)
          .gte('captured_at', signingReport.week_start)
          .lte('captured_at', signingReport.week_end + 'T23:59:59');
      }

      // Log audit
      await supabase.from('audit_log').insert({
        action: `${roleLabel}_approved`,
        user_id: user.id,
        record_id: signingReport.id,
        table_name: 'weekly_reports',
        new_data: { status: approvedStatus },
      });

      toast.success(`Report approved by ${roleLabel.toUpperCase()}`);
      setSigningReport(null);
      fetchReports();
    } catch (err) {
      toast.error((err as { message?: string })?.message ?? 'Unknown error');
    } finally {
      setSaving(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReport || !user || !rejectComment.trim()) return;
    setRejecting(true);

    try {
      const { error } = await supabase
        .from('weekly_reports')
        .update({ status: 'rejected' })
        .eq('id', rejectReport.id);

      if (error) throw error;

      // Note: report_flags.submission_id has FK to submissions table,
      // so we cannot insert a weekly_report ID here. Rejection is tracked via audit_log only.

      // Audit log
      await supabase.from('audit_log').insert({
        action: `${roleLabel}_rejected`,
        user_id: user.id,
        record_id: rejectReport.id,
        table_name: 'weekly_reports',
        new_data: { status: 'rejected', reason: rejectComment },
      });

      toast.success('Report rejected');
      setRejectReport(null);
      setRejectComment('');
      fetchReports();
    } catch (err) {
      toast.error((err as { message?: string })?.message ?? 'Unknown error');
    } finally {
      setRejecting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{roleLabel.toUpperCase()} Approvals</h1>
        <p className="text-muted-foreground">{reports.length} report{reports.length !== 1 ? 's' : ''} pending your approval</p>
      </div>

      {reports.length === 0 ? (
        <div className="bg-card rounded-xl border p-8 text-center text-muted-foreground">
          <FileText className="w-10 h-10 mx-auto mb-2" />
          <p>No reports pending your approval</p>
        </div>
      ) : (
        reports.map((r) => {
          const field_workerId = r.allocations?.field_worker_id;
          const field_workerName = field_workerId ? field_workerNames[field_workerId] || 'Loading…' : 'Unknown';
          const regionName = r.allocations?.regions?.name || 'Region';
          const isExpanded = expandedId === r.id;

          return (
            <Card key={r.id} className="overflow-hidden">
              <CardHeader
                className="pb-2 cursor-pointer hover:bg-muted/50 transition-colors"
                onClick={() => toggleExpand(r)}
              >
                <CardTitle className="text-base flex items-center justify-between">
                  <div>
                    <p className="font-semibold">{field_workerName}</p>
                    <p className="text-sm text-muted-foreground font-normal">{regionName}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{r.total_sq_feet?.toLocaleString() || 0} sq ft</Badge>
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Week: {new Date(r.week_start).toLocaleDateString()} — {new Date(r.week_end).toLocaleDateString()}
                </p>

                {/* Expanded: show submissions with before/after pairs */}
                {isExpanded && (
                  <div className="border-t pt-3 space-y-3">
                    {loadingSubs ? (
                      <div className="flex items-center justify-center py-6">
                        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                      </div>
                    ) : submissions.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-4">No submissions found</p>
                    ) : (
                      <div className="max-h-[60vh] overflow-y-auto space-y-3 pr-1">
                        {submissions.map((s) => (
                          <div key={s.id} className="bg-muted rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">#{s.entry_number} — {s.shop_name}</span>
                              <span className="text-xs text-muted-foreground">{Math.round(Number(s.sq_feet))} sq ft</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              {s.before_photo_url ? (
                                <div className="relative">
                                  <img src={s.before_photo_url} alt={`Before photo of ${s.shop_name}`} className="rounded-lg aspect-[4/3] object-cover w-full" />
                                  <span className="absolute top-1 left-1 bg-foreground/70 text-background text-[9px] px-1.5 py-0.5 rounded font-medium">BEFORE</span>
                                </div>
                              ) : (
                                <div className="bg-background rounded-lg aspect-[4/3] flex items-center justify-center text-xs text-muted-foreground">No photo</div>
                              )}
                              {s.after_photo_url ? (
                                <div className="relative">
                                  <img src={s.after_photo_url} alt={`After photo of ${s.shop_name}`} className="rounded-lg aspect-[4/3] object-cover w-full" />
                                  <span className="absolute top-1 left-1 bg-primary text-primary-foreground text-[9px] px-1.5 py-0.5 rounded font-medium">AFTER</span>
                                </div>
                              ) : (
                                <div className="bg-background rounded-lg aspect-[4/3] flex items-center justify-center text-xs text-muted-foreground">No photo</div>
                              )}
                            </div>
                            {/* `!= null` rather than a truthiness check: latitude 0 is
                                the equator, which runs through Kenya, and `&&` would
                                hide a perfectly valid reading taken on it. */}
                            {s.latitude != null && s.longitude != null && (
                              <p className="text-[10px] text-muted-foreground font-mono">
                                📍 {s.latitude.toFixed(5)}, {s.longitude.toFixed(5)}
                                {s.gps_accuracy_m != null && ` · ±${Math.round(s.gps_accuracy_m)}m`}
                              </p>
                            )}
                            {/* Set by the database, never by the device. See
                                20240325000011_location_trust_anchors.sql. */}
                            {s.location_imprecise === true && (
                              <p className="text-[10px] text-destructive font-medium">
                                ⚠ Location too imprecise to place this worker at the site
                                {s.gps_accuracy_m == null && ' — the device sent no accuracy'}
                              </p>
                            )}
                            {s.server_received_at && s.captured_at && (
                              <p className="text-[10px] text-muted-foreground">
                                Device time {new Date(s.captured_at).toLocaleString()} · received{' '}
                                {new Date(s.server_received_at).toLocaleString()}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Action buttons */}
                <div className="flex gap-3 pt-1">
                  <Button
                    variant="outline"
                    className="flex-1 h-12 border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    onClick={() => setRejectReport(r)}
                  >
                    <X className="w-4 h-4 mr-2" /> Reject
                  </Button>
                  <Button className="flex-1 h-12" onClick={() => setSigningReport(r)}>
                    <Check className="w-4 h-4 mr-2" /> Approve & Sign
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })
      )}

      {/* Signature Dialog */}
      <Dialog open={!!signingReport} onOpenChange={(open) => !open && setSigningReport(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Sign to Approve</DialogTitle>
          </DialogHeader>
          <div className="text-sm text-muted-foreground mb-2">
            <p>Approving report for <strong>{signingReport?.allocations?.regions?.name}</strong></p>
            <p>Week: {signingReport?.week_start} — {signingReport?.week_end}</p>
          </div>
          <SignatureCanvas
            onSave={handleApprove}
            onCancel={() => setSigningReport(null)}
            saving={saving}
          />
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={!!rejectReport} onOpenChange={(open) => !open && setRejectReport(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Report</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="text-sm text-muted-foreground">
              <p>Rejecting report for <strong>{rejectReport?.allocations?.regions?.name}</strong></p>
              <p>Week: {rejectReport?.week_start} — {rejectReport?.week_end}</p>
            </div>
            <div className="space-y-2">
              <Label>Reason for rejection *</Label>
              <Input
                value={rejectComment}
                onChange={(e) => setRejectComment(e.target.value)}
                placeholder="e.g. Photos are blurry, missing entries for 3 shops"
                className="h-12"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectReport(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={!rejectComment.trim() || rejecting}
            >
              {rejecting ? 'Rejecting…' : 'Reject Report'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ApprovalFlow;
