import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Loader2, TrendingUp, TrendingDown, ChevronRight, DollarSign } from 'lucide-react';

interface ProjectBudgetSummary {
  id: string;
  name: string;
  is_active: boolean;
  rate_per_sqft: number;
  totalSqFt: number;
  income: number;
  expense: number;
}

const FieldWorkerBudgetOverview = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectBudgetSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;

    const { data: projs } = await supabase
      .from('field_worker_projects')
      .select('id, name, is_active, rate_per_sqft')
      .eq('field_worker_id', user.id)
      .order('is_active', { ascending: false });

    if (!projs || projs.length === 0) {
      setProjects([]);
      setLoading(false);
      return;
    }

    const projectIds = projs.map((p: any) => p.id);

    // Fetch sq ft totals
    const { data: subs } = await supabase
      .from('submissions')
      .select('field_worker_project_id, sq_feet')
      .in('field_worker_project_id', projectIds);

    const sqFtMap: Record<string, number> = {};
    (subs || []).forEach((s: any) => {
      sqFtMap[s.field_worker_project_id] = (sqFtMap[s.field_worker_project_id] || 0) + Number(s.sq_feet || 0);
    });

    // Fetch budget totals
    const { data: entries } = await supabase
      .from('budget_entries')
      .select('field_worker_project_id, entry_type, amount')
      .in('field_worker_project_id', projectIds);

    const incomeMap: Record<string, number> = {};
    const expenseMap: Record<string, number> = {};
    (entries || []).forEach((e: any) => {
      if (e.entry_type === 'income') {
        incomeMap[e.field_worker_project_id] = (incomeMap[e.field_worker_project_id] || 0) + Number(e.amount);
      } else {
        expenseMap[e.field_worker_project_id] = (expenseMap[e.field_worker_project_id] || 0) + Number(e.amount);
      }
    });

    setProjects(
      projs.map((p: any) => ({
        id: p.id,
        name: p.name,
        is_active: p.is_active,
        rate_per_sqft: Number(p.rate_per_sqft || 0),
        totalSqFt: sqFtMap[p.id] || 0,
        income: incomeMap[p.id] || 0,
        expense: expenseMap[p.id] || 0,
      }))
    );
    setLoading(false);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const grandIncome = projects.reduce((s, p) => s + p.income, 0);
  const grandExpense = projects.reduce((s, p) => s + p.expense, 0);
  const grandEarnings = projects.reduce((s, p) => s + p.totalSqFt * p.rate_per_sqft, 0);
  const grandBalance = grandIncome - grandExpense;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Budget Overview</h1>

      {/* Overview cards */}
      <div className="grid grid-cols-2 gap-2">
        <Card>
          <CardContent className="p-3 text-center">
            <DollarSign className="w-4 h-4 mx-auto text-primary mb-1" />
            <p className="text-[10px] text-muted-foreground">Expected Earnings</p>
            <p className="text-base font-bold text-primary">KES {grandEarnings.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 text-center">
            <p className="text-[10px] text-muted-foreground">Balance</p>
            <p className={`text-base font-bold ${grandBalance >= 0 ? 'text-green-600' : 'text-red-500'}`}>
              KES {grandBalance.toLocaleString()}
            </p>
            <div className="flex justify-center gap-3 mt-1">
              <span className="text-[10px] text-green-600 flex items-center gap-0.5">
                <TrendingUp className="w-3 h-3" /> {grandIncome.toLocaleString()}
              </span>
              <span className="text-[10px] text-red-500 flex items-center gap-0.5">
                <TrendingDown className="w-3 h-3" /> {grandExpense.toLocaleString()}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Project list */}
      {projects.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            <p className="font-medium">No projects yet</p>
            <p className="text-sm mt-1">Create a project first, then track your budget here</p>
          </CardContent>
        </Card>
      ) : (
        projects.map((p) => {
          const earnings = p.totalSqFt * p.rate_per_sqft;
          const balance = p.income - p.expense;
          return (
            <Card
              key={p.id}
              className="cursor-pointer hover:bg-muted/50 transition-colors"
              onClick={() => navigate(`/field_worker/projects/${p.id}/budget`)}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm truncate">{p.name}</p>
                      <Badge variant={p.is_active ? 'default' : 'secondary'} className="text-[10px] shrink-0">
                        {p.is_active ? 'In Use' : 'Paused'}
                      </Badge>
                    </div>
                    <div className="flex gap-4 mt-2">
                      <div>
                        <p className="text-[10px] text-muted-foreground">Earnings</p>
                        <p className="text-xs font-bold text-primary">KES {earnings.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground">Income</p>
                        <p className="text-xs font-bold text-green-600">+{p.income.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground">Expenses</p>
                        <p className="text-xs font-bold text-red-500">-{p.expense.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground">Balance</p>
                        <p className={`text-xs font-bold ${balance >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                          {balance >= 0 ? '+' : ''}{balance.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </div>
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
};

export default FieldWorkerBudgetOverview;
