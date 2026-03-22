import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useSupabaseMutation, crud } from '@/hooks/use-supabase-mutation';
import { useFormDialog } from '@/hooks/use-form-dialog';
import { fetchSum } from '@/hooks/use-paginated-query';
import { budgetEntrySchema, getFieldErrors } from '@/lib/validation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, Plus, ChevronLeft, ChevronRight, TrendingUp, TrendingDown, Trash2, ArrowLeft, Pencil } from 'lucide-react';
import { toast } from 'sonner';

interface BudgetEntry {
  id: string;
  entry_type: 'income' | 'expense';
  description: string;
  amount: number;
  entry_date: string;
}

interface ProjectInfo {
  id: string;
  name: string;
  rate_per_sqft: number;
}

const PAGE_SIZE = 5;

const FieldWorkerBudget = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { saving: savingRate, mutate: mutateRate } = useSupabaseMutation();
  const { saving, mutate } = useSupabaseMutation();
  const dialog = useFormDialog<BudgetEntry>();

  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [totalSqFt, setTotalSqFt] = useState(0);
  const [rate, setRate] = useState('');

  const [incomeEntries, setIncomeEntries] = useState<BudgetEntry[]>([]);
  const [expenseEntries, setExpenseEntries] = useState<BudgetEntry[]>([]);
  const [incomeTotal, setIncomeTotal] = useState(0);
  const [expenseTotal, setExpenseTotal] = useState(0);
  const [incomeCount, setIncomeCount] = useState(0);
  const [expenseCount, setExpenseCount] = useState(0);
  const [incomePage, setIncomePage] = useState(0);
  const [expensePage, setExpensePage] = useState(0);
  const [loading, setLoading] = useState(true);

  // Form state
  const [formType, setFormType] = useState<'income' | 'expense'>('income');
  const [formDesc, setFormDesc] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));

  const baseFilters = { field_worker_project_id: projectId!, field_worker_id: user?.id! };

  const loadProject = useCallback(async () => {
    if (!user || !projectId) return;

    const { data: proj } = await supabase
      .from('field_worker_projects')
      .select('id, name, rate_per_sqft')
      .eq('id', projectId)
      .eq('field_worker_id', user.id)
      .single();

    if (proj) {
      setProject(proj as any);
      setRate(String((proj as any).rate_per_sqft || 0));
    }

    const { data: subs } = await supabase
      .from('submissions')
      .select('sq_feet')
      .eq('field_worker_project_id', projectId)
      .eq('field_worker_id', user.id);

    const total = (subs || []).reduce((sum: number, s: any) => sum + (Number(s.sq_feet) || 0), 0);
    setTotalSqFt(total);
  }, [user, projectId]);

  const loadEntries = useCallback(async (type: 'income' | 'expense', page: number) => {
    if (!user || !projectId) return;

    const from = page * PAGE_SIZE;
    const filters = { ...baseFilters, entry_type: type };

    const { data, count } = await supabase
      .from('budget_entries')
      .select('*', { count: 'exact' })
      .eq('field_worker_project_id', projectId)
      .eq('field_worker_id', user.id)
      .eq('entry_type', type)
      .order('entry_date', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    const totalAmount = await fetchSum('budget_entries', 'amount', filters);

    if (type === 'income') {
      setIncomeEntries((data || []) as BudgetEntry[]);
      setIncomeCount(count || 0);
      setIncomeTotal(totalAmount);
    } else {
      setExpenseEntries((data || []) as BudgetEntry[]);
      setExpenseCount(count || 0);
      setExpenseTotal(totalAmount);
    }
  }, [user, projectId]);

  useEffect(() => {
    const init = async () => {
      await loadProject();
      await Promise.all([loadEntries('income', 0), loadEntries('expense', 0)]);
      setLoading(false);
    };
    init();
  }, [loadProject, loadEntries]);

  useEffect(() => { loadEntries('income', incomePage); }, [incomePage, loadEntries]);
  useEffect(() => { loadEntries('expense', expensePage); }, [expensePage, loadEntries]);

  const reloadAll = async () => {
    setIncomePage(0);
    setExpensePage(0);
    await Promise.all([loadEntries('income', 0), loadEntries('expense', 0)]);
  };

  const handleSaveRate = () => {
    if (!projectId) return;
    mutateRate(
      () => crud.update('field_worker_projects', { rate_per_sqft: Number(rate) || 0 }, projectId),
      { successMessage: 'Rate saved!' }
    );
  };

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const handleSaveEntry = async () => {
    if (!user || !projectId) return;

    const result = budgetEntrySchema.safeParse({
      description: formDesc,
      amount: Number(formAmount) || undefined,
      entryDate: formDate,
    });

    if (!result.success) {
      setFormErrors(getFieldErrors(result));
      toast.error('Please fix validation errors');
      return;
    }
    setFormErrors({});

    const entryData = {
      entry_type: formType,
      description: result.data.description,
      amount: result.data.amount,
      entry_date: result.data.entryDate,
    };

    const success = await mutate(
      () =>
        dialog.isEditing
          ? crud.update('budget_entries', entryData, dialog.editing!.id)
          : crud.insert('budget_entries', { ...entryData, field_worker_id: user.id, field_worker_project_id: projectId }),
      {
        successMessage: dialog.isEditing ? 'Entry updated!' : 'Entry added!',
        onSuccess: async () => {
          dialog.close();
          resetForm();
          setFormErrors({});
          await reloadAll();
        },
      }
    );
  };

  const handleDelete = async (entry: BudgetEntry) => {
    await mutate(
      () => crud.remove('budget_entries', entry.id),
      {
        successMessage: 'Entry removed',
        onSuccess: () => {
          if (entry.entry_type === 'income') loadEntries('income', incomePage);
          else loadEntries('expense', expensePage);
        },
      }
    );
  };

  const resetForm = () => {
    setFormDesc('');
    setFormAmount('');
    setFormDate(new Date().toISOString().slice(0, 10));
  };

  const openForm = (type: 'income' | 'expense') => {
    setFormType(type);
    resetForm();
    dialog.openNew();
  };

  const openEdit = (entry: BudgetEntry) => {
    setFormType(entry.entry_type);
    setFormDesc(entry.description);
    setFormAmount(String(entry.amount));
    setFormDate(entry.entry_date);
    dialog.openEdit(entry);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!project) {
    return <p className="text-center text-muted-foreground py-10">Project not found</p>;
  }

  const earnings = totalSqFt * (Number(rate) || 0);
  const balance = incomeTotal - expenseTotal;
  const incomePages = Math.ceil(incomeCount / PAGE_SIZE);
  const expensePages = Math.ceil(expenseCount / PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => navigate('/field_worker/budget')}>
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <h1 className="text-xl font-bold truncate">Budget tracker for {project.name}</h1>
      </div>

      {/* Earnings Calculator */}
      <Card className="border-primary/30">
        <CardHeader className="pb-2 px-4 pt-4">
          <CardTitle className="text-sm">Project Earnings</CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 space-y-3">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-[10px] text-muted-foreground uppercase">Total Sq Ft</p>
              <p className="text-lg font-bold">{totalSqFt.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground uppercase">Rate/Sq Ft</p>
              <div className="flex gap-1">
                <Input type="number" value={rate} onChange={(e) => setRate(e.target.value)} className="h-8 text-center text-sm" min={0} />
                <Button size="sm" variant="outline" className="h-8 px-2 text-xs shrink-0" onClick={handleSaveRate} disabled={savingRate}>
                  {savingRate ? <Loader2 className="w-3 h-3 animate-spin" /> : '✓'}
                </Button>
              </div>
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground uppercase">Total Earnings</p>
              <p className="text-lg font-bold text-primary">{earnings.toLocaleString()}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Balance Summary */}
      <div className="grid grid-cols-3 gap-2">
        <Card>
          <CardContent className="p-3 text-center">
            <p className="text-[10px] text-muted-foreground">Income</p>
            <p className="text-sm font-bold text-green-600">+{incomeTotal.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 text-center">
            <p className="text-[10px] text-muted-foreground">Expenses</p>
            <p className="text-sm font-bold text-red-500">-{expenseTotal.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 text-center">
            <p className="text-[10px] text-muted-foreground">Balance</p>
            <p className={`text-sm font-bold ${balance >= 0 ? 'text-green-600' : 'text-red-500'}`}>
              {balance >= 0 ? '+' : ''}{balance.toLocaleString()}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Add Entry Button */}
      <Button size="sm" className="w-full" onClick={() => openForm('income')}>
        <Plus className="w-4 h-4 mr-1" /> Add Entry
      </Button>

      {/* Two Columns: Income & Expense */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <h2 className="text-sm font-semibold flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-green-600" />
            Income
          </h2>
          {incomeEntries.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">No income yet</p>
          ) : (
            incomeEntries.map((e) => (
              <EntryRow key={e.id} entry={e} onDelete={handleDelete} onEdit={openEdit} />
            ))
          )}
          {incomePages > 1 && <Pagination page={incomePage} total={incomePages} onChange={setIncomePage} />}
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5 text-red-500" />
            Expenses
          </h2>
          {expenseEntries.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">No expenses yet</p>
          ) : (
            expenseEntries.map((e) => (
              <EntryRow key={e.id} entry={e} onDelete={handleDelete} onEdit={openEdit} />
            ))
          )}
          {expensePages > 1 && <Pagination page={expensePage} total={expensePages} onChange={setExpensePage} />}
        </div>
      </div>

      {/* Entry Dialog */}
      <Dialog open={dialog.open} onOpenChange={(open) => { if (!open) dialog.close(); else dialog.setOpen(open); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog.isEditing ? 'Edit' : 'Add'} {formType === 'income' ? 'Income' : 'Expense'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Type *</Label>
              <Select value={formType} onValueChange={(v) => setFormType(v as 'income' | 'expense')}>
                <SelectTrigger className="h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="income">Income</SelectItem>
                  <SelectItem value="expense">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Description *</Label>
              <Input value={formDesc} onChange={(e) => { setFormDesc(e.target.value); setFormErrors((p) => ({ ...p, description: '' })); }} placeholder={formType === 'income' ? 'e.g. Client payment' : 'e.g. Paint purchase'} className={`h-12 ${formErrors.description ? 'border-destructive' : ''}`} maxLength={200} />
              {formErrors.description && <p className="text-xs text-destructive">{formErrors.description}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Amount *</Label>
              <Input type="number" value={formAmount} onChange={(e) => { setFormAmount(e.target.value); setFormErrors((p) => ({ ...p, amount: '' })); }} placeholder="0" min={1} max={99999999} className={`h-12 ${formErrors.amount ? 'border-destructive' : ''}`} />
              {formErrors.amount && <p className="text-xs text-destructive">{formErrors.amount}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Date *</Label>
              <Input type="date" value={formDate} onChange={(e) => { setFormDate(e.target.value); setFormErrors((p) => ({ ...p, entryDate: '' })); }} className={`h-12 ${formErrors.entryDate ? 'border-destructive' : ''}`} />
              {formErrors.entryDate && <p className="text-xs text-destructive">{formErrors.entryDate}</p>}
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={dialog.close}>Cancel</Button>
            <Button onClick={handleSaveEntry} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              {dialog.isEditing ? 'Save' : 'Add'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

/* ---- Sub-components ---- */

const EntryRow = ({ entry, onDelete, onEdit }: { entry: BudgetEntry; onDelete: (e: BudgetEntry) => void; onEdit: (e: BudgetEntry) => void }) => (
  <Card>
    <CardContent className="p-2.5">
      <div className="flex items-start justify-between gap-1">
        <div className="min-w-0">
          <p className="text-xs font-medium truncate">{entry.description}</p>
          <p className="text-[10px] text-muted-foreground">{new Date(entry.entry_date).toLocaleDateString()}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className={`text-xs font-bold ${entry.entry_type === 'income' ? 'text-green-600' : 'text-red-500'}`}>
            {entry.entry_type === 'income' ? '+' : '-'}{Number(entry.amount).toLocaleString()}
          </span>
          <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => onEdit(entry)}>
            <Pencil className="w-3 h-3 text-muted-foreground" />
          </Button>
          <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => onDelete(entry)}>
            <Trash2 className="w-3 h-3 text-muted-foreground" />
          </Button>
        </div>
      </div>
    </CardContent>
  </Card>
);

const Pagination = ({ page, total, onChange }: { page: number; total: number; onChange: (p: number) => void }) => (
  <div className="flex items-center justify-center gap-2 pt-1">
    <Button variant="ghost" size="icon" className="h-6 w-6" disabled={page === 0} onClick={() => onChange(page - 1)}>
      <ChevronLeft className="w-3.5 h-3.5" />
    </Button>
    <span className="text-[10px] text-muted-foreground">{page + 1}/{total}</span>
    <Button variant="ghost" size="icon" className="h-6 w-6" disabled={page >= total - 1} onClick={() => onChange(page + 1)}>
      <ChevronRight className="w-3.5 h-3.5" />
    </Button>
  </div>
);

export default FieldWorkerBudget;
