import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { useAuth } from '@/lib/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Check, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { APPROVAL_STATUS } from '@/lib/constants';

interface ReportAllocation {
  id: string;
  field_worker_id: string;
  regions: { name: string } | null;
}

interface WeeklyReport {
  id: string;
  week_start: string;
  week_end: string | null;
  total_sq_feet: number | null;
  status: string | null;
  allocations: ReportAllocation | null;
}

const ApprovalsPage = () => {
  const { role } = useAuth();
  const [reports, setReports] = useState<WeeklyReport[]>([]);
  const [loading, setLoading] = useState(true);

  const pendingStatus = role === 'supervisor' ? APPROVAL_STATUS.PENDING_SUPERVISOR : APPROVAL_STATUS.PENDING_MANAGER;

  const fetchReports = useCallback(async () => {
    const { data } = await supabase
      .from('weekly_reports')
      .select('*, allocations(id, field_worker_id, regions(name))')
      .eq('status', pendingStatus)
      .order('week_start', { ascending: false });
    setReports(
      (data || []).map((r) => ({
        id: r.id,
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

  const handleApprove = async (reportId: string) => {
    const nextStatus = role === 'supervisor' ? APPROVAL_STATUS.PENDING_MANAGER : APPROVAL_STATUS.APPROVED;
    const { error } = await supabase
      .from('weekly_reports')
      .update({ status: nextStatus })
      .eq('id', reportId);
    if (error) { toast.error(error.message); return; }
    toast.success('Report approved');
    fetchReports();
  };

  if (loading) return <p className="text-center py-8 text-muted-foreground">Loading...</p>;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Pending Approvals</h1>
      {reports.length === 0 ? (
        <div className="bg-card rounded-xl border p-8 text-center text-muted-foreground">
          <FileText className="w-10 h-10 mx-auto mb-2" />
          <p>No reports pending your approval</p>
        </div>
      ) : (
        reports.map((r) => (
          <Card key={r.id}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center justify-between">
                {r.allocations?.regions?.name || 'Region'}
                <Badge variant="secondary">{r.status}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-sm text-muted-foreground">
                <p>Week: {new Date(r.week_start).toLocaleDateString()} — {new Date(r.week_end).toLocaleDateString()}</p>
                <p>Total: {r.total_sq_feet} sq ft</p>
              </div>
              <Button onClick={() => handleApprove(r.id)} className="w-full h-12">
                <Check className="w-4 h-4 mr-2" />
                Approve
              </Button>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
};

export default ApprovalsPage;
