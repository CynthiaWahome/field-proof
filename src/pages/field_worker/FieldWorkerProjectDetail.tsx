import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { ArrowLeft, Camera, MapPin, Loader2, Trash2, Pencil, AlertTriangle, Check, X, ChevronLeft, ChevronRight, CalendarIcon } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import ListPagination from '@/components/ListPagination';
import { db } from '@/lib/db';
import { onSyncChange } from '@/lib/sync';
import { toast } from 'sonner';
import { mapOfflineSubmissionToUI } from '@/lib/mappers';
import { withResolvedPhotos } from '@/lib/photo-urls';
import { logger } from '@/lib/logger';
import { withTimeout, DEFAULT_TIMEOUT_MS } from '@/lib/with-timeout';
import { FIELD_WORKER_PROJECT_COLUMNS } from '@/hooks/use-field_worker-projects';

interface Submission {
  id: string;
  shop_name: string;
  sq_feet: number;
  entry_number: number;
  status: string;
  before_photo_url: string | null;
  after_photo_url: string | null;
  created_at: string;
  source: 'remote' | 'local';
  localId?: number;
}

interface ProjectInfo {
  id: string;
  name: string;
  county: string;
  subcounty: string | null;
  ward: string | null;
  site_name: string | null;
  supervisor_name: string | null;
  manager_name: string | null;
  is_active: boolean;
}

const EDITABLE_STATUSES = ['draft', 'queued', 'failed'];

const statusBadge = (status: string) => {
  switch (status) {
    case 'submitted': return <Badge className="bg-primary text-primary-foreground text-[10px]">Submitted</Badge>;
    case 'approved': return <Badge variant="secondary" className="text-[10px]">Approved</Badge>;
    case 'flagged': return <Badge variant="destructive" className="text-[10px]"><AlertTriangle className="w-3 h-3 mr-1" />Flagged</Badge>;
    case 'queued': return <Badge variant="secondary" className="text-[10px]">Queued</Badge>;
    case 'syncing': return <Badge variant="secondary" className="text-[10px]">Syncing</Badge>;
    case 'failed': return <Badge variant="destructive" className="text-[10px]">Sync Failed</Badge>;
    case 'draft': return <Badge variant="outline" className="text-[10px]">Draft</Badge>;
    default: return <Badge variant="outline" className="text-[10px]">{status}</Badge>;
  }
};

function startOfDay(d: Date) {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}
function endOfDay(d: Date) {
  const r = new Date(d);
  r.setHours(23, 59, 59, 999);
  return r;
}

const FieldWorkerProjectDetail = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [project, setProject] = useState<ProjectInfo | null>(null);
  /**
   * The project could not be read -- not the same as there being no such project.
   * Kept apart so a failed lookup still renders the submissions held on this
   * device, which is the only reason to open this screen with no signal.
   */
  const [projectUnavailable, setProjectUnavailable] = useState(false);
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Filters
  const [tab, setTab] = useState<'all' | 'daily' | 'weekly'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dailyDate, setDailyDate] = useState<Date>(new Date());
  const [weekStart, setWeekStart] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() - d.getDay()); 
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [weekEnd, setWeekEnd] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() - d.getDay() + 6);
    d.setHours(23, 59, 59, 999);
    return d;
  });

  const [subPage, setSubPage] = useState(0);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', county: '', subcounty: '', ward: '', site_name: '', supervisor_name: '', manager_name: '' });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!user || !projectId) return;
    // setLoading(false) moved into a finally. It used to sit on the last line, so
    // anything that threw above it left this screen on its spinner for good.
    try {
      // allSettled, not all. With Promise.all a failing or hanging Supabase call
      // takes the whole batch down and the local read is discarded with it -- so a
      // submission captured offline, sitting safely in IndexedDB, became invisible
      // in the app. On an offline-first product the local half is the half that
      // must survive.
      //
      // Each remote call also gets a deadline. allSettled stops a rejection from
      // taking the batch down, but it still waits for every promise -- so one
      // request that never answers, which is what a stalled mobile connection
      // produces, would hold this screen open indefinitely. Rejecting and hanging
      // are different failures; handling one is not handling the other.
      const [projSettled, subsSettled, localSettled] = await Promise.allSettled([
        withTimeout(
          supabase.from('field_worker_projects').select(FIELD_WORKER_PROJECT_COLUMNS).eq('id', projectId).eq('field_worker_id', user.id).maybeSingle(),
          DEFAULT_TIMEOUT_MS, 'project lookup',
        ),
        withTimeout(
          supabase.from('submissions').select('id, shop_name, sq_feet, entry_number, status, before_photo_url, after_photo_url, created_at, location_name')
            .eq('field_worker_project_id', projectId).eq('field_worker_id', user.id).order('created_at', { ascending: false }),
          DEFAULT_TIMEOUT_MS, 'remote submissions',
        ),
        db.submissions.where('field_worker_id').equals(user.id).toArray(),
      ]);

      // Three outcomes, and conflating them is what kept the queued rows hidden:
      // the lookup failed, the lookup succeeded and found nothing, or it found a
      // project. Only the middle one means "no such project".
      if (projSettled.status === 'rejected') {
        logger.warn('project_detail.project_load_failed', { error: projSettled.reason });
        setProjectUnavailable(true);
      } else if (projSettled.value.error) {
        logger.warn('project_detail.project_load_failed', { error: projSettled.value.error });
        setProjectUnavailable(true);
      } else {
        setProjectUnavailable(false);
        if (projSettled.value.data) setProject(projSettled.value.data);
      }

      if (subsSettled.status === 'rejected') {
        logger.warn('project_detail.remote_submissions_unavailable', { error: subsSettled.reason });
      } else if (subsSettled.value.error) {
        logger.warn('project_detail.remote_submissions_unavailable', { error: subsSettled.value.error });
      }

      if (localSettled.status === 'rejected') {
        logger.error('project_detail.local_submissions_failed', { error: localSettled.reason });
      }

      const localRows = localSettled.status === 'fulfilled' ? localSettled.value : [];
      const localPending = localRows
        .filter((r) => ['queued', 'syncing', 'failed'].includes(r.status) && r.field_worker_project_id === projectId)
        .map((r) => ({
          ...mapOfflineSubmissionToUI(r),
          source: 'local' as const,
          localId: r.id,
        }));

      const remoteData = subsSettled.status === 'fulfilled' ? subsSettled.value.data : null;
      const remoteRows: Submission[] = (remoteData || []).map((s) => ({ ...s, source: 'remote' as const }));

      const ordered = [...localPending, ...remoteRows]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      // Signing needs the network. If it cannot run, show the rows unsigned rather
      // than nothing: a local row's blob: preview still renders, and a remote row
      // without a signed URL is a missing thumbnail rather than a missing record.
      try {
        setAllSubmissions(await withResolvedPhotos(ordered));
      } catch (err) {
        logger.warn('project_detail.photo_signing_unavailable', { error: err });
        setAllSubmissions(ordered);
      }
    } finally {
      setLoading(false);
    }
  }, [user, projectId]);

  const filteredSubmissions = useMemo(() => {
    return allSubmissions.filter(s => {
      // 1. Status Filter
      if (statusFilter !== 'all' && s.status !== statusFilter) {
        return false;
      }

      // 2. Date Filter
      const d = new Date(s.created_at).getTime();
      if (tab === 'daily') {
        if (d < startOfDay(dailyDate).getTime() || d > endOfDay(dailyDate).getTime()) return false;
      } else if (tab === 'weekly') {
        if (d < startOfDay(weekStart).getTime() || d > endOfDay(weekEnd).getTime()) return false;
      }

      return true;
    });
  }, [allSubmissions, tab, statusFilter, dailyDate, weekStart, weekEnd]);

  // Reset page to 0 if filters change
  useEffect(() => {
    setSubPage(0);
  }, [tab, statusFilter, dailyDate, weekStart, weekEnd]);

  const SUB_PAGE_SIZE = 10;
  const subTotalPages = Math.ceil(filteredSubmissions.length / SUB_PAGE_SIZE);
  const paginatedSubmissions = useMemo(
    () => filteredSubmissions.slice(subPage * SUB_PAGE_SIZE, (subPage + 1) * SUB_PAGE_SIZE),
    [filteredSubmissions, subPage]
  );

  // mapOfflineSubmissionToUI calls URL.createObjectURL for every local photo on
  // every load, so each load mints a fresh set of blob: URLs for the same
  // images. Tracking only the current array would leak every previous set until
  // the document unloaded. This holds the URLs this screen owns and releases the
  // ones the new array no longer references.
  //
  // Effects run after commit, so by the time this compares sets the new URLs are
  // already rendered and the retired ones are referenced by nothing.
  const ownedBlobUrlsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const live = new Set<string>();
    for (const s of allSubmissions) {
      if (s.before_photo_url?.startsWith('blob:')) live.add(s.before_photo_url);
      if (s.after_photo_url?.startsWith('blob:')) live.add(s.after_photo_url);
    }
    for (const url of ownedBlobUrlsRef.current) {
      if (!live.has(url)) URL.revokeObjectURL(url);
    }
    ownedBlobUrlsRef.current = live;
  }, [allSubmissions]);

  useEffect(() => {
    loadData();
    const unsub = onSyncChange(loadData);
    return () => {
      unsub();
      // Every URL this screen still owns, released on the way out.
      for (const url of ownedBlobUrlsRef.current) URL.revokeObjectURL(url);
      ownedBlobUrlsRef.current.clear();
    };
  }, [loadData]);

  const handleDeleteLocal = async (localId: number) => {
    try {
      await db.submissions.delete(localId);
      toast.success('Submission deleted');
      loadData();
    } catch {
      toast.error('Failed to delete');
    }
  };

  const handleDeleteRemote = async (id: string) => {
    try {
      const { error } = await supabase.from('submissions').delete().eq('id', id);
      if (error) throw error;
      toast.success('Submission deleted');
      loadData();
    } catch {
      toast.error('Failed to delete');
    }
  };

  const startEditing = () => {
    if (!project) return;
    setEditForm({
      name: project.name,
      county: project.county,
      subcounty: project.subcounty || '',
      ward: project.ward || '',
      site_name: project.site_name || '',
      supervisor_name: project.supervisor_name || '',
      manager_name: project.manager_name || '',
    });
    setEditing(true);
  };

  const handleSaveProject = async () => {
    if (!projectId || !editForm.name.trim() || !editForm.county.trim()) {
      toast.error('Name and county are required');
      return;
    }
    setSaving(true);
    const { error } = await supabase.from('field_worker_projects').update({
      name: editForm.name.trim(),
      county: editForm.county.trim(),
      subcounty: editForm.subcounty.trim() || null,
      ward: editForm.ward.trim() || null,
      site_name: editForm.site_name.trim() || null,
      supervisor_name: editForm.supervisor_name.trim() || null,
      manager_name: editForm.manager_name.trim() || null,
    }).eq('id', projectId);
    setSaving(false);
    if (error) {
      toast.error('Failed to update project');
    } else {
      toast.success('Project updated');
      setEditing(false);
      loadData();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  // Only a lookup that succeeded and returned nothing means the project is gone.
  // A lookup that *failed* must still render, because the submissions waiting on
  // this device are the whole reason someone opens this screen offline -- and
  // hiding them behind "Project not found" was the bug, not the data loss.
  if (!project && !projectUnavailable) {
    return (
      <div className="space-y-4">
        <p className="text-muted-foreground text-center py-8">Project not found</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">

      {projectUnavailable && (
        <p className="text-[11px] text-muted-foreground border rounded-md px-3 py-2">
          Project details could not be loaded. Entries saved on this device are shown below
          and will sync when you are back online.
        </p>
      )}

      {/* Project info */}
      <Card>
        <CardContent className="p-4">
          {editing ? (
            <div className="space-y-3">
              <div>
                <Label htmlFor="edit-name" className="text-xs">Project Name *</Label>
                <Input id="edit-name" value={editForm.name} onChange={(e) => setEditForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div>
                <Label htmlFor="edit-county" className="text-xs">County *</Label>
                <Input id="edit-county" value={editForm.county} onChange={(e) => setEditForm(f => ({ ...f, county: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="edit-subcounty" className="text-xs">Subcounty</Label>
                  <Input id="edit-subcounty" value={editForm.subcounty} onChange={(e) => setEditForm(f => ({ ...f, subcounty: e.target.value }))} />
                </div>
                <div>
                  <Label htmlFor="edit-ward" className="text-xs">Ward</Label>
                  <Input id="edit-ward" value={editForm.ward} onChange={(e) => setEditForm(f => ({ ...f, ward: e.target.value }))} />
                </div>
              </div>
              <div>
                <Label htmlFor="edit-site" className="text-xs">Site Name</Label>
                <Input id="edit-site" value={editForm.site_name} onChange={(e) => setEditForm(f => ({ ...f, site_name: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="edit-supervisor" className="text-xs">Supervisor Name</Label>
                  <Input id="edit-supervisor" value={editForm.supervisor_name} onChange={(e) => setEditForm(f => ({ ...f, supervisor_name: e.target.value }))} />
                </div>
                <div>
                  <Label htmlFor="edit-manager" className="text-xs">Manager Name</Label>
                  <Input id="edit-manager" value={editForm.manager_name} onChange={(e) => setEditForm(f => ({ ...f, manager_name: e.target.value }))} />
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <Button size="sm" onClick={handleSaveProject} disabled={saving} className="flex-1">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Check className="w-4 h-4 mr-1" />} Save
                </Button>
                <Button size="sm" variant="outline" onClick={() => setEditing(false)} disabled={saving}>
                  <X className="w-4 h-4 mr-1" /> Cancel
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h1 className="text-xl font-bold">{project?.name ?? 'Project'}</h1>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {project?.county && <Badge variant="outline" className="text-[10px]">{project.county}</Badge>}
                    {project?.subcounty && <Badge variant="outline" className="text-[10px]">{project?.subcounty}</Badge>}
                    {project?.ward && <Badge variant="outline" className="text-[10px]">{project?.ward}</Badge>}
                    {project?.site_name && <Badge variant="outline" className="text-[10px]">{project?.site_name}</Badge>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={startEditing}>
                    <Pencil className="w-4 h-4" />
                  </Button>
                  {/* Only when the status is actually known. With project null --
                      which is now a state this screen renders in -- `project?.is_active`
                      is undefined, and the badge would have declared an active
                      project "Closed". Saying nothing beats saying something wrong
                      about a record someone is relying on. */}
                  {project && (
                    <Badge variant={project.is_active ? 'default' : 'secondary'} className="text-[10px]">
                      {project.is_active ? 'Active' : 'Closed'}
                    </Badge>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {project?.supervisor_name && <Badge variant="secondary" className="text-[10px]">Supervisor: {project?.supervisor_name}</Badge>}
                {project?.manager_name && <Badge variant="secondary" className="text-[10px]">Manager: {project?.manager_name}</Badge>}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Submissions Header & Filters */}
      <div className="space-y-3 mt-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Submissions ({filteredSubmissions.length})</h2>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[110px] h-8 text-xs">
              <SelectValue placeholder="All Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="submitted">Submitted</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="flagged">Flagged</SelectItem>
              <SelectItem value="draft">Drafts</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as 'all' | 'daily' | 'weekly')}>
          <div className="flex items-center gap-2">
            <TabsList className="grid grid-cols-3 shrink-0 h-8">
              <TabsTrigger value="all" className="text-xs">All</TabsTrigger>
              <TabsTrigger value="daily" className="text-xs">Daily</TabsTrigger>
              <TabsTrigger value="weekly" className="text-xs">Weekly</TabsTrigger>
            </TabsList>

            {tab === 'daily' && (
              <div className="flex items-center gap-1 flex-1">
                <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setDailyDate((d) => { const n = new Date(d); n.setDate(n.getDate() - 1); return n; })}>
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="gap-1.5 h-8 flex-1 text-xs px-2">
                      <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
                      {format(dailyDate, 'dd MMM yy')}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="center">
                    <Calendar mode="single" selected={dailyDate} onSelect={(d) => d && setDailyDate(d)} disabled={(d) => d > new Date()} className={cn("p-3 pointer-events-auto")} />
                  </PopoverContent>
                </Popover>
                <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setDailyDate((d) => { const n = new Date(d); n.setDate(n.getDate() + 1); return n; })} disabled={startOfDay(dailyDate).getTime() >= startOfDay(new Date()).getTime()}>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            )}

            {tab === 'weekly' && (
              <div className="flex items-center gap-1 flex-1">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="gap-1.5 h-8 flex-1 text-xs px-2">
                      <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
                      {format(weekStart, 'dd MMM')}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={weekStart} onSelect={(d) => d && setWeekStart(d)} disabled={(d) => d > new Date()} className={cn("p-3 pointer-events-auto")} />
                  </PopoverContent>
                </Popover>
                <span className="text-muted-foreground text-xs shrink-0">→</span>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="gap-1.5 h-8 flex-1 text-xs px-2">
                      <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
                      {format(weekEnd, 'dd MMM')}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar mode="single" selected={weekEnd} onSelect={(d) => d && setWeekEnd(d)} disabled={(d) => d > new Date() || d < weekStart} className={cn("p-3 pointer-events-auto")} />
                  </PopoverContent>
                </Popover>
              </div>
            )}
          </div>
        </Tabs>
      </div>

      {filteredSubmissions.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            <p>No submissions yet</p>
            <p className="text-sm mt-1">Tap "New Submission" to add your first entry</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {paginatedSubmissions.map((s) => {
            const canEdit = EDITABLE_STATUSES.includes(s.status);
            return (
              <Card key={s.id} className={s.status === 'flagged' ? 'border-destructive' : ''}>
                <CardContent className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="font-semibold text-sm truncate">
                          {s.entry_number > 0 ? `${s.entry_number}. ` : ''}{s.shop_name}
                        </p>
                        {s.source === 'local' && <Badge variant="outline" className="text-[10px]">Local</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">{Math.round(Number(s.sq_feet))} sq ft</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{new Date(s.created_at).toLocaleDateString()}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {statusBadge(s.status)}
                    </div>
                  </div>

                  {(s.before_photo_url || s.after_photo_url) && (
                    <div className="grid grid-cols-2 gap-1.5 mt-2">
                      {s.before_photo_url && <img src={s.before_photo_url} alt={`Before photo of ${s.shop_name}`} className="rounded aspect-[4/3] object-contain bg-muted w-full" />}
                      {s.after_photo_url && <img src={s.after_photo_url} alt={`After photo of ${s.shop_name}`} className="rounded aspect-[4/3] object-contain bg-muted w-full" />}
                    </div>
                  )}

                  {/* CRUD actions for editable submissions */}
                  {canEdit && (
                    <div className="flex gap-2 mt-2 pt-2 border-t border-border">
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="destructive" size="sm" className="h-8 text-xs">
                            <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete submission?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will permanently remove "{s.shop_name}" from this project. This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => {
                                if (s.source === 'local' && s.localId) {
                                  handleDeleteLocal(s.localId);
                                } else {
                                  handleDeleteRemote(s.id);
                                }
                              }}
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
          <ListPagination page={subPage} totalPages={subTotalPages} onPageChange={setSubPage} />
        </>
      )}
    </div>
  );
};

export default FieldWorkerProjectDetail;
