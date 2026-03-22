import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FolderPlus, Loader2, Check, Pencil, Trash2, Power, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import {
  useFieldWorkerProjects,
  MAX_PROJECTS,
  FieldWorkerProject,
  emptyForm,
  ProjectForm,
} from '@/hooks/use-field_worker-projects';

const FieldWorkerProjects = () => {
  const navigate = useNavigate();
  const {
    projects, loading, saving, deleting, formErrors, setFormErrors,
    loadProjects, saveProject, deleteProject, toggleActive,
  } = useFieldWorkerProjects();

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ProjectForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FieldWorkerProject | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const setField = (key: keyof ProjectForm, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  useEffect(() => { loadProjects(); }, [loadProjects]);

  const openCreate = () => {
    if (projects.length >= MAX_PROJECTS) {
      toast.error(`You can only have ${MAX_PROJECTS} projects. Delete one to create a new one.`);
      return;
    }
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (p: FieldWorkerProject) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      county: p.county || '',
      subcounty: p.subcounty || '',
      ward: p.ward || '',
      siteName: p.site_name || '',
      supervisorName: p.supervisor_name || '',
      managerName: p.manager_name || '',
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    const ok = await saveProject(form, editingId);
    if (ok) {
      setForm(emptyForm);
      setEditingId(null);
      setShowForm(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const ok = await deleteProject(deleteTarget.id);
    if (ok) {
      setDeleteTarget(null);
      setDeleteConfirmText('');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Projects</h1>
          <p className="text-xs text-muted-foreground">{projects.length}/{MAX_PROJECTS} projects used</p>
        </div>
        <Button size="sm" onClick={openCreate} disabled={projects.length >= MAX_PROJECTS}>
          <FolderPlus className="w-4 h-4 mr-2" />
          New
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {projects.length === 0 ? (
          <Card className="border-dashed py-12">
            <CardContent className="flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
                <FolderPlus className="w-6 h-6 text-muted-foreground" />
              </div>
              <h3 className="font-semibold text-lg">No projects yet</h3>
              <p className="text-sm text-muted-foreground max-w-xs mt-1">
                Create a project to start tracking your branding jobs and evidence.
              </p>
              <Button variant="outline" className="mt-6" onClick={openCreate}>
                Create New Project
              </Button>
            </CardContent>
          </Card>
        ) : (
          projects.map((p) => (
            <Card key={p.id} className={!p.is_active ? 'opacity-75 grayscale bg-muted/30' : 'border-primary/10 shadow-sm'}>
              <CardContent className="p-5">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-bold text-lg leading-none">{p.name}</h3>
                      {p.is_active ? (
                        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 text-[10px] font-bold uppercase tracking-widest px-1.5 py-0">In Use</Badge>
                      ) : (
                        <Badge variant="outline" className="bg-slate-50 text-slate-500 border-slate-200 text-[10px] font-bold uppercase tracking-widest px-1.5 py-0">Paused</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono uppercase text-muted-foreground">
                      <span>{p.county}</span>
                      {p.subcounty && <span>• {p.subcounty}</span>}
                      {p.ward && <span>• {p.ward}</span>}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={() => openEdit(p)}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setDeleteTarget(p)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div className="p-3 bg-muted/50 rounded-lg">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Supervisor</p>
                    <p className="text-sm font-medium truncate">{p.supervisor_name || 'Not assigned'}</p>
                  </div>
                  <div className="p-3 bg-muted/50 rounded-lg">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Manager</p>
                    <p className="text-sm font-medium truncate">{p.manager_name || 'Not assigned'}</p>
                  </div>
                </div>

                <div className="flex gap-2 pt-2 border-t">
                  <Button
                    className="flex-1 rounded-none h-10 font-bold uppercase tracking-wider text-xs"
                    onClick={() => navigate(`/field_worker/submit?projectId=${p.id}`)}
                    disabled={!p.is_active}
                  >
                    <Check className="w-4 h-4 mr-2" />
                    Start Visit
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 rounded-none h-10 font-bold uppercase tracking-wider text-xs bg-transparent"
                    onClick={() => toggleActive(p)}
                  >
                    <Power className="w-4 h-4 mr-2" />
                    {p.is_active ? 'Pause' : 'Activate'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Project Form Dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-md p-0 overflow-hidden border-0 shadow-2xl sm:rounded-none">
          <DialogHeader className="p-6 bg-primary text-primary-foreground">
            <DialogTitle className="text-xl font-black uppercase tracking-tighter italic">
              {editingId ? 'Edit Project' : 'New Project'}
            </DialogTitle>
            <DialogDescription className="text-primary-foreground/70 font-mono text-xs uppercase">
              {editingId ? 'Update project parameters' : 'Initialize a new branding site'}
            </DialogDescription>
          </DialogHeader>
          <div className="p-6 space-y-5 bg-background">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Project Name *</Label>
              <Input
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                placeholder="e.g. Safaricom Branding Q1"
                className="h-12 rounded-none border-2 focus-visible:ring-0 focus-visible:border-primary transition-colors"
              />
              {formErrors.name && <p className="text-[10px] font-bold uppercase text-destructive mt-1">{formErrors.name}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">County *</Label>
                <Input
                  value={form.county}
                  onChange={(e) => setField('county', e.target.value)}
                  placeholder="e.g. Nairobi"
                  className="h-12 rounded-none border-2 focus-visible:ring-0 focus-visible:border-primary transition-colors"
                />
                {formErrors.county && <p className="text-[10px] font-bold uppercase text-destructive mt-1">{formErrors.county}</p>}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Sub-County</Label>
                <Input
                  value={form.subcounty}
                  onChange={(e) => setField('subcounty', e.target.value)}
                  placeholder="e.g. Westlands"
                  className="h-12 rounded-none border-2 focus-visible:ring-0 focus-visible:border-primary transition-colors"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Ward</Label>
                <Input
                  value={form.ward}
                  onChange={(e) => setField('ward', e.target.value)}
                  placeholder="e.g. Highridge"
                  className="h-12 rounded-none border-2 focus-visible:ring-0 focus-visible:border-primary transition-colors"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Site Name</Label>
                <Input
                  value={form.siteName}
                  onChange={(e) => setField('siteName', e.target.value)}
                  placeholder="e.g. Westlands Mall"
                  className="h-12 rounded-none border-2 focus-visible:ring-0 focus-visible:border-primary transition-colors"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Supervisor Name</Label>
                <Input
                  value={form.supervisorName}
                  onChange={(e) => setField('supervisorName', e.target.value)}
                  placeholder="e.g. John Doe"
                  className="h-12 rounded-none border-2 focus-visible:ring-0 focus-visible:border-primary transition-colors bg-muted/20"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Manager Name</Label>
                <Input
                  value={form.managerName}
                  onChange={(e) => setField('managerName', e.target.value)}
                  placeholder="e.g. Jane Smith"
                  className="h-12 rounded-none border-2 focus-visible:ring-0 focus-visible:border-primary transition-colors bg-muted/20"
                />
              </div>
            </div>
          </div>
          <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3 sm:justify-end">
            <Button variant="outline" onClick={() => setShowForm(false)} className="flex-1 rounded-none h-12 uppercase font-bold text-xs tracking-widest">
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving} className="flex-1 rounded-none h-12 uppercase font-bold text-xs tracking-widest">
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {editingId ? 'Update' : 'Initialize'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="sm:rounded-none border-0">
          <DialogHeader>
            <DialogTitle className="uppercase font-black tracking-tighter text-destructive">Destroy Project?</DialogTitle>
            <DialogDescription className="font-mono text-xs uppercase py-2">
              This will permanently delete <span className="font-bold text-foreground">"{deleteTarget?.name}"</span> and ALL associated evidence and submissions. This action is immutable.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-3">
            <Label className="text-[10px] font-bold uppercase tracking-widest">Type the project name to confirm:</Label>
            <Input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={deleteTarget?.name}
              className="h-12 rounded-none border-2 border-destructive/20 focus-visible:border-destructive"
            />
          </div>
          <DialogFooter className="flex flex-row gap-3">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} className="flex-1 rounded-none uppercase font-bold text-xs tracking-widest">
              Abort
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting || deleteConfirmText !== deleteTarget?.name}
              className="flex-1 rounded-none h-12 uppercase font-bold text-xs tracking-widest"
            >
              {deleting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : null}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FieldWorkerProjects;
