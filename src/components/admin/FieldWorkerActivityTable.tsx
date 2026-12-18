import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2 } from 'lucide-react';

interface FieldWorkerRow {
  userId: string;
  name: string;
  region: string;
  todayShops: number;
  weekSqFt: number;
  lastSubmission: string | null;
  status: 'active' | 'idle';
}

interface RegionAllocation {
  field_worker_id: string;
  regions: { name: string } | { name: string }[] | null;
}

const FieldWorkerActivityTable = () => {
  const [field_workers, setFieldWorkers] = useState<FieldWorkerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFieldWorkerActivity();
  }, []);

  const fetchFieldWorkerActivity = async () => {
    try {
      // Get all field_workers
      const { data: roles } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'field_worker');

      if (!roles?.length) { setLoading(false); return; }

      const field_workerIds = roles.map((r) => r.user_id);

      // Get profiles
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .in('user_id', field_workerIds);

      // Get allocations with region names
      const { data: allocations } = await supabase
        .from('allocations')
        .select('field_worker_id, regions(name)')
        .in('field_worker_id', field_workerIds);

      // Get submissions
      const today = new Date().toISOString().split('T')[0];
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());

      const { data: submissions } = await supabase
        .from('submissions')
        .select('field_worker_id, sq_feet, created_at')
        .in('field_worker_id', field_workerIds)
        .gte('created_at', weekStart.toISOString());

      const profileMap = new Map(profiles?.map((p) => [p.user_id, p.full_name]) || []);
      const regionMap = new Map(
        allocations?.map((a) => {
          const regions = a.regions as unknown as { name: string } | { name: string }[] | null;
          const region = Array.isArray(regions) ? regions[0]?.name : regions?.name;
          return [a.field_worker_id, region || '—'];
        }) || []
      );

      const rows: FieldWorkerRow[] = field_workerIds.map((id) => {
        const subs = submissions?.filter((s) => s.field_worker_id === id) || [];
        const todaySubs = subs.filter((s) => s.created_at.startsWith(today));
        const weekSqFt = subs.reduce((sum, s) => sum + Number(s.sq_feet || 0), 0);
        const sorted = [...subs].sort((a, b) => b.created_at.localeCompare(a.created_at));
        const lastSub = sorted[0]?.created_at || null;

        const hoursSinceLast = lastSub
          ? (Date.now() - new Date(lastSub).getTime()) / (1000 * 60 * 60)
          : Infinity;

        return {
          userId: id,
          name: profileMap.get(id) || 'Unknown',
          region: regionMap.get(id) || '—',
          todayShops: todaySubs.length,
          weekSqFt,
          lastSubmission: lastSub,
          status: hoursSinceLast < 24 ? 'active' : 'idle',
        };
      });

      // Sort: active first, then by today's shops desc
      rows.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        return b.todayShops - a.todayShops;
      });

      setFieldWorkers(rows);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    const now = new Date();
    const diffH = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60));
    if (diffH < 1) return 'Just now';
    if (diffH < 24) return `${diffH}h ago`;
    return d.toLocaleDateString();
  };

  if (loading) {
    return (
      <div className="bg-card rounded-xl border p-6">
        <h2 className="text-lg font-semibold mb-4">FieldWorker Activity</h2>
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-card rounded-xl border">
      <div className="p-4 border-b">
        <h2 className="text-lg font-semibold">FieldWorker Activity</h2>
        <p className="text-sm text-muted-foreground">{field_workers.length} field_workers registered</p>
      </div>
      {field_workers.length === 0 ? (
        <p className="text-muted-foreground text-center py-8">No field_workers found</p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Region</TableHead>
                <TableHead className="text-center">Today</TableHead>
                <TableHead className="text-right">Week Sq Ft</TableHead>
                <TableHead>Last Entry</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {field_workers.map((p) => (
                <TableRow key={p.userId}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell className="text-muted-foreground">{p.region}</TableCell>
                  <TableCell className="text-center font-semibold">{p.todayShops}</TableCell>
                  <TableCell className="text-right">{p.weekSqFt.toLocaleString()}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">{formatTime(p.lastSubmission)}</TableCell>
                  <TableCell>
                    <Badge variant={p.status === 'active' ? 'default' : 'secondary'}>
                      {p.status === 'active' ? 'Active' : 'Idle'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
};

export default FieldWorkerActivityTable;
