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
      ward: p.ward || '',
      siteName: p.site_name || '',
      seName: p.se_name || '',
      zsmName: p.zsm_name || '',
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
          <FolderPlus className="w-4 h-4 mr-1.5" />
          New
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardContent className="p-4 space-y-3">
            <h2 className="font-semibold text-sm">{editingId ? 'Edit Project' : 'New Project'}</h2>
            <div className="space-y-1.5">
              <Label>Project Name *</Label>
              <Input value={form.name} onChange={(e) => { setField('name', e.target.value); setFormErrors((p) => ({ ...p, name: '' })); }} placeholder="e.g. Safaricom Branding Q1" className={`h-12 ${formErrors.name ? 'border-destructive' : ''}`} maxLength={100} />
              {formErrors.name && <p className="text-xs text-destructive">{formErrors.name}</p>}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>County *</Label>
                <Input value={form.county} onChange={(e) => { setField('county', e.target.value); setFormErrors((p) => ({ ...p, county: '' })); }} placeholder="e.g. Nairobi" className={`h-12 ${formErrors.county ? 'border-destructive' : ''}`} maxLength={100} />
                {formErrors.county && <p className="text-xs text-destructive">{formErrors.county}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Subcounty</Label>
                <Input value={form.subcounty} onChange={(e) => setField('subcounty', e.target.value)} placeholder="e.g. Rongai" className="h-12" maxLength={100} />
              </div>
              <div className="space-y-1.5">
                <Label>Ward</Label>
                <Input value={form.ward} onChange={(e) => setField('ward', e.target.value)} placeholder="e.g. Westlands" className="h-12" maxLength={100} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Site Name</Label>
                <Input value={form.siteName} onChange={(e) => setField('siteName', e.target.value)} placeholder="e.g. Junction Mall" className="h-12" maxLength={150} />
              </div>
              <div className="space-y-1.5">
                <Label>Supervisor Name</Label>
                <Input value={form.seName} onChange={(e) => setField('seName', e.target.value)} placeholder="e.g. Jane Doe" className="h-12" maxLength={100} />
              </div>
              <div className="space-y-1.5">
                <Label>Manager Name</Label>
                <Input value={form.zsmName} onChange={(e) => setField('zsmName', e.target.value)} placeholder="e.g. John Smith" className="h-12" maxLength={100} />
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleSave} disabled={saving || !form.name.trim() || !form.county.trim()} className="flex-1 h-12">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 mr-1.5" />}
                {editingId ? 'Update Project' : 'Create Project'}
              </Button>
              <Button variant="outline" className="h-12" onClick={() => { setShowForm(false); setEditingId(null); setForm(emptyForm); }}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {projects.length === 0 && !showForm ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            <FolderPlus className="w-10 h-10 mx-auto mb-2" />
            <p className="font-medium">No projects yet</p>
            <p className="text-sm mt-1">Create a project to group your submissions by location</p>
          </CardContent>
        </Card>
      ) : (
        projects.map((p) => (
          <Card key={p.id} className={p.is_active ? 'border-primary/50' : ''}>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 cursor-pointer" onClick={() => navigate(`/field_worker/projects/${p.id}`)}>
                  <p className="font-semibold truncate">{p.name}</p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {p.county && <Badge variant="secondary" className="text-[10px]">County: {p.county}</Badge>}
                    {p.ward && <Badge variant="secondary" className="text-[10px]">Ward: {p.ward}</Badge>}
                    {p.site_name && <Badge variant="secondary" className="text-[10px]">Site: {p.site_name}</Badge>}
                    {p.se_name && <Badge variant="secondary" className="text-[10px]">Supervisor: {p.se_name}</Badge>}
                    {p.zsm_name && <Badge variant="secondary" className="text-[10px]">Manager: {p.zsm_name}</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">Created {new Date(p.created_at).toLocaleDateString()}</p>
                </div>
                <Badge variant={p.is_active ? 'default' : 'secondary'} className="text-[10px] shrink-0">
                  {p.is_active ? 'In Use' : 'Paused'}
                </Badge>
              </div>
              <div className="flex gap-2 pt-1 border-t border-border">
                <Button variant={p.is_active ? 'outline' : 'default'} size="sm" className="h-9 flex-1 text-xs" onClick={() => toggleActive(p)}>
                  <Power className={`w-4 h-4 mr-1.5 ${p.is_active ? 'text-green-500' : ''}`} />
                  {p.is_active ? 'Pause' : 'Activate'}
                </Button>
                <Button variant="outline" size="sm" className="h-9 flex-1 text-xs" onClick={() => openEdit(p)}>
                  <Pencil className="w-4 h-4 mr-1.5" />Edit
                </Button>
                <Button variant="outline" size="sm" className="h-9 flex-1 text-xs" onClick={() => navigate(`/field_worker/projects/${p.id}/budget`)}>
                  <Wallet className="w-4 h-4 mr-1.5" />Budget
                </Button>
                <Button variant="outline" size="sm" className="h-9 text-xs text-destructive hover:text-destructive" onClick={() => setDeleteTarget(p)}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))
      )}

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
            <Input value={deleteConfirmText} onChange={(e) => setDeleteConfirmText(e.target.value)} placeholder="DELETE" className="h-12" autoFocus />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => { setDeleteTarget(null); setDeleteConfirmText(''); }} disabled={deleting}>Cancel</Button>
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

export default FieldWorkerProjects;
