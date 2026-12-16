import { useEffect, useState, useCallback } from 'react';
import { Camera, Ruler, FolderPlus, MapPin, Loader2, Check, Power, Pencil, Trash2, Wallet } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useNavigate } from 'react-router-dom';
import { getPendingStats } from '@/lib/sync';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useFieldWorkerProjects, FieldWorkerProject } from '@/hooks/use-field_worker-projects';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const FieldWorkerDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    projects,
    loading,
    toggling,
    deleting,
    saving,
    loadProjects,
    toggleActive,
    saveProject,
    deleteProject
  } = useFieldWorkerProjects();

  const [todayCount, setTodayCount] = useState(0);
  const [weeklySqFt, setWeeklySqFt] = useState(0);
  const [pending, setPending] = useState(0);
  const [pendingMb, setPendingMb] = useState('0.0');
  const [field_workerName, setFieldWorkerName] = useState('');

  // Create project form
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [county, setCounty] = useState('');
  const [subcounty, setSubcounty] = useState('');
  const [ward, setWard] = useState('');
  const [siteName, setSiteName] = useState('');
  const [supervisorName, setSupervisorName] = useState('');
  const [managerName, setManagerName] = useState('');

  useEffect(() => {
    if (user) {
      getPendingStats(user.id).then(s => {
        setPending(s.count);
        setPendingMb(s.mb);
      });

      supabase
        .from('profiles')
        .select('full_name')
        .eq('user_id', user.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.full_name) setFieldWorkerName(data.full_name.split(' ')[0]);
        });

      const today = new Date().toISOString().split('T')[0];
      supabase
        .from('submissions')
        .select('id')
        .eq('field_worker_id', user.id)
        .gte('created_at', today)
        .then(({ data }) => setTodayCount(data?.length || 0));

      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      supabase
        .from('submissions')
        .select('sq_feet')
        .eq('field_worker_id', user.id)
        .gte('created_at', weekStart.toISOString())
        .then(({ data }) => {
          setWeeklySqFt(Math.round(data?.reduce((sum, s) => sum + Number(s.sq_feet || 0), 0) || 0));
        });
    }

    loadProjects();
  }, [user, loadProjects]);

  // Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<FieldWorkerProject | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const openEdit = (p: FieldWorkerProject) => {
    setEditingId(p.id);
    setName(p.name);
    setCounty(p.county || '');
    setSubcounty(p.subcounty || '');
    setWard(p.ward || '');
    setSiteName(p.site_name || '');
    setSupervisorName(p.supervisor_name || '');
    setManagerName(p.manager_name || '');
    setShowForm(true);
  };

  const handleSave = async () => {
    const success = await saveProject({
      name,
      county,
      subcounty,
      ward,
      siteName,
      supervisorName,
      managerName
    }, editingId);

    if (success) {
      setName(''); setCounty(''); setSubcounty(''); setWard(''); setSiteName(''); setSupervisorName(''); setManagerName('');
      setEditingId(null);
      setShowForm(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const success = await deleteProject(deleteTarget.id);
    if (success) {
      setDeleteTarget(null);
      setDeleteConfirmText('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            {field_workerName ? `Hello ${field_workerName} 👋` : 'Hello 👋'}
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">Your projects & progress</p>
        </div>

      </div>

      {/* Compact stats row */}
      <div className="grid grid-cols-3 gap-2">
        <div className="stat-card text-center">
          <Camera className="w-4 h-4 text-primary mx-auto mb-1" />
          <p className="text-lg font-bold">{todayCount}</p>
          <p className="text-[10px] text-muted-foreground">Today</p>
        </div>
        <div className="stat-card text-center">
          <Ruler className="w-4 h-4 text-primary mx-auto mb-1" />
          <p className="text-lg font-bold">{Math.round(weeklySqFt).toLocaleString()}</p>
          <p className="text-[10px] text-muted-foreground">Weekly Sq Ft</p>
        </div>
        <div className="stat-card text-center">
          <p className="text-lg font-bold">
            {pending}
            {pending > 0 && <span className="text-xs font-normal text-muted-foreground ml-1">({pendingMb}MB)</span>}
          </p>
          <p className="text-[10px] text-muted-foreground">Pending Sync</p>
        </div>
      </div>

      {/* Create Project Button */}
      <Button onClick={() => { setShowForm(!showForm); setEditingId(null); setName(''); setCounty(''); setWard(''); setSiteName(''); setSupervisorName(''); setManagerName(''); }} className="w-full h-12 text-base font-semibold">
        <FolderPlus className="w-5 h-5 mr-2" />
        {showForm ? 'Cancel' : 'Create New Project'}
      </Button>

      {/* Create/Edit Project Form */}
      {showForm && (
        <Card>
          <CardContent className="p-4 space-y-3">
            <h2 className="font-semibold text-sm">{editingId ? 'Edit Project' : 'New Project'}</h2>
            <div className="space-y-1.5">
              <Label>Project Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Safaricom Branding Q1" className="h-12" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>County *</Label>
                <Input value={county} onChange={(e) => setCounty(e.target.value)} placeholder="e.g. Nairobi" className="h-12" />
              </div>
              <div className="space-y-1.5">
                <Label>Subcounty</Label>
                <Input value={subcounty} onChange={(e) => setSubcounty(e.target.value)} placeholder="e.g. Rongai" className="h-12" />
              </div>
              <div className="space-y-1.5">
                <Label>Ward</Label>
                <Input value={ward} onChange={(e) => setWard(e.target.value)} placeholder="e.g. Westlands" className="h-12" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Site Name</Label>
                <Input value={siteName} onChange={(e) => setSiteName(e.target.value)} placeholder="e.g. Junction Mall" className="h-12" />
              </div>
              <div className="space-y-1.5">
                <Label>Supervisor Name</Label>
                <Input value={supervisorName} onChange={(e) => setSupervisorName(e.target.value)} placeholder="e.g. Jane Doe" className="h-12" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Manager Name</Label>
                <Input value={managerName} onChange={(e) => setManagerName(e.target.value)} placeholder="e.g. John Smith" className="h-12" />
              </div>
            </div>
            <Button onClick={handleSave} disabled={saving || !name.trim() || !county.trim()} className="w-full h-12">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 mr-1.5" />}
              {editingId ? 'Update Project' : 'Create Project'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Projects List */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : projects.length === 0 && !showForm ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            <FolderPlus className="w-10 h-10 mx-auto mb-2" />
            <p className="font-medium">No projects yet</p>
            <p className="text-sm mt-1">Create a project to start adding submissions</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          <h2 className="text-lg font-bold">Projects</h2>
          {projects.map((p) => (
            <Card key={p.id} className={p.is_active ? 'border-primary/50' : ''}>
              <CardContent className="p-4 space-y-3">
                {/* Project info — tap to view detail */}
                <div
                  className="cursor-pointer"
                  onClick={() => navigate(`/field_worker/projects/${p.id}`)}
                >
                  <div className="flex items-center gap-2">
                    <p className="font-semibold truncate">{p.name}</p>
                    <Badge variant={p.is_active ? 'default' : 'secondary'} className="text-[10px] shrink-0">
                      {p.is_active ? 'Active' : 'Paused'}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1 text-sm text-muted-foreground mt-0.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    {p.county}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {p.subcounty && <Badge variant="secondary" className="text-[10px]">Subcounty: {p.subcounty}</Badge>}
                    {p.ward && <Badge variant="secondary" className="text-[10px]">Ward: {p.ward}</Badge>}
                    {p.site_name && <Badge variant="secondary" className="text-[10px]">Site: {p.site_name}</Badge>}
                    {p.supervisor_name && <Badge variant="secondary" className="text-[10px]">Supervisor: {p.supervisor_name}</Badge>}
                    {p.manager_name && <Badge variant="secondary" className="text-[10px]">Manager: {p.manager_name}</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1.5">
                    {p.submission_count ?? '—'} {p.submission_count === 1 ? 'entry' : 'entries'}
                  </p>
                </div>

                {/* Action buttons */}
                <div className="flex gap-2 pt-2 border-t border-border">
                  <Button
                    variant={p.is_active ? 'outline' : 'default'}
                    size="sm"
                    className="h-9 flex-1 text-xs"
                    onClick={() => toggleActive(p)}
                    disabled={toggling}
                  >
                    {toggling ? (
                      <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
                    ) : (
                      <Power className={`w-4 h-4 mr-1.5 ${p.is_active ? 'text-green-500' : ''}`} />
                    )}
                    {p.is_active ? 'Pause' : 'Activate'}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 flex-1 text-xs"
                    onClick={() => openEdit(p)}
                  >
                    <Pencil className="w-4 h-4 mr-1.5" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 flex-1 text-xs"
                    onClick={() => navigate(`/field_worker/projects/${p.id}/budget`)}
                  >
                    <Wallet className="w-4 h-4 mr-1.5" />
                    Budget
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 text-xs text-destructive hover:text-destructive"
                    onClick={() => setDeleteTarget(p)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Delete confirmation dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) { setDeleteTarget(null); setDeleteConfirmText(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Project</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete <strong>{deleteTarget?.name}</strong>? This permanently deletes the project and all submissions tied to it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label className="text-sm text-muted-foreground">Type <strong>DELETE</strong> to confirm</Label>
            <Input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="h-12"
              autoFocus
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => { setDeleteTarget(null); setDeleteConfirmText(''); }} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting || deleteConfirmText !== 'DELETE'}>
              {deleting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : null}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FieldWorkerDashboard;
