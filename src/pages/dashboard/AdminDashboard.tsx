import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import FieldWorkerActivityTable from '@/components/admin/FieldWorkerActivityTable';
import FraudAlertsPanel from '@/components/admin/FraudAlertsPanel';
import StatsCards from '@/components/admin/StatsCards';
import StatsCardsSkeleton from '@/components/admin/StatsCardsSkeleton';

const AdminDashboard = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState<{ field_workers: number; submissions: number; projects: number; flags: number; sqFt: number; reports: number } | null>(null);

  useEffect(() => {
    Promise.all([
      supabase.from('user_roles').select('id', { count: 'exact', head: true }).eq('role', 'field_worker'),
      supabase.from('submissions').select('sq_feet'),
      supabase.from('projects').select('id', { count: 'exact', head: true }),
      supabase.from('report_flags').select('id', { count: 'exact', head: true }).is('resolved_at', null),
      supabase.from('weekly_reports').select('id', { count: 'exact', head: true }),
    ]).then(([field_workers, submissions, projects, flags, reports]) => {
      const totalSqFt = Math.round(submissions.data?.reduce((sum, s) => sum + Number(s.sq_feet || 0), 0) || 0);
      setStats({
        field_workers: field_workers.count || 0,
        submissions: submissions.data?.length || 0,
        projects: projects.count || 0,
        flags: flags.count || 0,
        sqFt: totalSqFt,
        reports: reports.count || 0,
      });
    });
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">BrandTrack operations overview</p>
      </div>

      {stats ? <StatsCards stats={stats} /> : <StatsCardsSkeleton />}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <FieldWorkerActivityTable />
        </div>
        <div>
          <FraudAlertsPanel />
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
