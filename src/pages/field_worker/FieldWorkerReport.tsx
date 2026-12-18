import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import { onSyncChange, syncAllPending } from '@/lib/sync';
import { Card, CardContent } from '@/components/ui/card';
import { mapOfflineSubmissionToUI } from '@/lib/mappers';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import {
  FileText, Download, Share2, Loader2,
  ChevronLeft, ChevronRight, CalendarIcon, FileDown, Pencil, Check, X,
  WifiOff, RefreshCw, Archive,
} from 'lucide-react';
import { Label } from '@/components/ui/label';
import { useReverseGeocode } from '@/hooks/use-reverse-geocode';
import { toast } from 'sonner';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import JSZip from 'jszip';
import { generatePhotoPptx } from '@/lib/report-photo-pptx';
import { generateDailyDocx } from '@/lib/report-daily-docx';
import { imageUrlToBase64 } from '@/lib/report-data';
import { reverseGeocode } from '@/hooks/use-reverse-geocode';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { withResolvedPhotos } from '@/lib/photo-urls';
import { logger } from '@/lib/logger';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { withTimeout, DEFAULT_TIMEOUT_MS } from '@/lib/with-timeout';
import { FIELD_WORKER_PROJECT_COLUMNS } from '@/hooks/use-field_worker-projects';

interface Submission {
  id: string;
  shop_name: string;
  shop_phone: string | null;
  sq_feet: number;
  length_ft: number | null;
  height_ft: number | null;
  latitude: number | null;
  longitude: number | null;
  location_name: string | null;
  before_photo_url: string | null;
  after_photo_url: string | null;
  created_at: string;
  status: string;
  entry_number: number;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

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

const FieldWorkerReport = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'daily' | 'weekly'>('daily');
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState<string | null>(null);
  const [field_workerName, setFieldWorkerName] = useState('');
  const [field_workerRegion, setFieldWorkerArea] = useState('');
  const [projectName, setProjectName] = useState('');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectLoaded, setProjectLoaded] = useState(false);
  const [projectCounty, setProjectCounty] = useState('');
  const [projectSubcounty, setProjectSubcounty] = useState('');
  const [projectWard, setProjectWard] = useState('');
  const [projectSiteName, setProjectSiteName] = useState('');
  const [projectSupervisorName, setProjectSupervisorName] = useState('');
  const [projectManagerName, setProjectManagerName] = useState('');
  const [confirmReportOpen, setConfirmReportOpen] = useState(false);
  const [confirmCounty, setConfirmCounty] = useState('');
  const [confirmSubcounty, setConfirmSubcounty] = useState('');
  const [confirmWard, setConfirmWard] = useState('');
  const [confirmSiteName, setConfirmSiteName] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);


  const [editingLocation, setEditingLocation] = useState(false);
  const [editCounty, setEditCounty] = useState('');
  const [editSubcounty, setEditSubcounty] = useState('');
  const [editWard, setEditWard] = useState('');
  const [editSiteName, setEditSiteName] = useState('');
  const [savingLocation, setSavingLocation] = useState(false);

  const startEditingLocation = () => {
    setEditCounty(projectCounty);
    setEditSubcounty(projectSubcounty);
    setEditWard(projectWard);
    setEditSiteName(projectSiteName);
    setEditingLocation(true);
  };

  const saveLocation = async () => {
    if (!activeProjectId) {
      toast.error('No active project to update');
      return;
    }
    setSavingLocation(true);
    const { error } = await supabase
      .from('field_worker_projects')
      .update({
        county: editCounty.trim() || '',
        subcounty: editSubcounty.trim() || null,
        ward: editWard.trim() || null,
        site_name: editSiteName.trim() || null,
      })
      .eq('id', activeProjectId);
    setSavingLocation(false);
    if (error) {
      toast.error('Failed to save: ' + error.message);
      return;
    }
    setProjectCounty(editCounty.trim());
    setProjectSubcounty(editSubcounty.trim());
    setProjectWard(editWard.trim());
    setProjectSiteName(editSiteName.trim());
    setEditingLocation(false);
    toast.success('Location details updated');
  };

  // Daily: single date
  const [dailyDate, setDailyDate] = useState<Date>(new Date());

  // Weekly: custom start & end
  const [weekStart, setWeekStart] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() - d.getDay()); // Sunday
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [weekEnd, setWeekEnd] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() - d.getDay() + 6);
    d.setHours(23, 59, 59, 999);
    return d;
  });

  // Area field (auto-fill from project, editable)
  const [areaInput, setAreaInput] = useState('');

  // WhatsApp preview/share
  const [sharePreviewOpen, setSharePreviewOpen] = useState(false);

  // Computed range based on tab
  const rangeStart = useMemo(() => (tab === 'daily' ? startOfDay(dailyDate) : startOfDay(weekStart)), [tab, dailyDate, weekStart]);
  const rangeEnd = useMemo(() => (tab === 'daily' ? endOfDay(dailyDate) : endOfDay(weekEnd)), [tab, dailyDate, weekEnd]);
  const rangeLabel = useMemo(() => {
    if (tab === 'daily') return format(dailyDate, 'PPP');
    return `${format(weekStart, 'PP')} — ${format(weekEnd, 'PP')}`;
  }, [tab, dailyDate, weekStart, weekEnd]);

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
    for (const s of submissions) {
      if (s.before_photo_url?.startsWith('blob:')) live.add(s.before_photo_url);
      if (s.after_photo_url?.startsWith('blob:')) live.add(s.after_photo_url);
    }
    for (const url of ownedBlobUrlsRef.current) {
      if (!live.has(url)) URL.revokeObjectURL(url);
    }
    ownedBlobUrlsRef.current = live;
  }, [submissions]);

  useEffect(() => {
    const unsub = onSyncChange(() => setRefreshKey((prev) => prev + 1));
    return () => {
      unsub();
      // Every URL this screen still owns, released on the way out.
      for (const url of ownedBlobUrlsRef.current) URL.revokeObjectURL(url);
      ownedBlobUrlsRef.current.clear();
    };
  }, []);

  // Refresh project data when page mounts (to get latest from database)
  useEffect(() => {
    setRefreshKey((prev) => prev + 1);
  }, []);

  // Fetch field_worker profile + area from active project
  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from('profiles').select('full_name').eq('user_id', user.id).maybeSingle(),
      supabase.from('field_worker_projects').select(FIELD_WORKER_PROJECT_COLUMNS).eq('field_worker_id', user.id),
    ]).then(([profileRes, projectRes]) => {
      setFieldWorkerName(profileRes.data?.full_name || user.email || 'FieldWorker');
      const proj = (projectRes.data || []).find((p) => p.is_active === true);
      const area = proj?.county || '';
      setFieldWorkerArea(area);
      if (!areaInput) setAreaInput(area);
      setActiveProjectId(proj?.id || null);
      setProjectName(proj?.name || '');
      setProjectCounty(proj?.county || '');
      setProjectSubcounty(proj?.subcounty || '');
      setProjectWard(proj?.ward || '');
      setProjectSiteName(proj?.site_name || '');
      setProjectSupervisorName(proj?.supervisor_name || '');
      setProjectManagerName(proj?.manager_name || '');
      setProjectLoaded(true);
    });
  }, [user, refreshKey, areaInput]);

  // ISO strings for the Supabase range query, ms values for numeric local filter.
  // Hoisted out of the dependency array: the lint rule cannot statically check
  // member expressions like `.getTime()`/`.toISOString()`, and these are stable
  // per range.
  const rangeStartIso = rangeStart.toISOString();
  const rangeEndIso = rangeEnd.toISOString();
  const rangeStartMs = rangeStart.getTime();
  const rangeEndMs = rangeEnd.getTime();

  // Fetch submissions for the range (filtered by active project)
  useEffect(() => {
    if (!user) { setLoading(false); return; }
    if (!projectLoaded) return; // wait for project metadata before fetching
    setLoading(true);

    let remoteQuery = supabase
      .from('submissions')
      .select('id, shop_name, shop_phone, sq_feet, length_ft, height_ft, latitude, longitude, location_name, before_photo_url, after_photo_url, created_at, status, entry_number')
      .eq('field_worker_id', user.id)
      .gte('created_at', rangeStartIso)
      .lte('created_at', rangeEndIso)
      .order('created_at', { ascending: true });

    // Filter by active project if one exists
    if (activeProjectId) {
      remoteQuery = remoteQuery.eq('field_worker_project_id', activeProjectId);
    }

    // allSettled, not all: with Promise.all a remote failure discarded the local
    // rows alongside it, so entries captured offline vanished from the report
    // they were captured for -- and the screen blamed the load instead.
    Promise.allSettled([
      // Deadline as well as allSettled: allSettled survives a rejection but still
      // waits for a request that never answers, which is how a stalled connection
      // keeps a screen loading forever.
      withTimeout(remoteQuery, DEFAULT_TIMEOUT_MS, 'report entries'),
      db.submissions.where('field_worker_id').equals(user.id).toArray(),
    ])
      .then(async ([subsSettled, localSettled]) => {
        if (subsSettled.status === 'rejected') {
          logger.warn('report.remote_entries_unavailable', { error: subsSettled.reason });
        } else if (subsSettled.value.error) {
          logger.warn('report.remote_entries_unavailable', { error: subsSettled.value.error });
        }
        if (localSettled.status === 'rejected') {
          logger.error('report.local_entries_failed', { error: localSettled.reason });
        }

        const localRows = localSettled.status === 'fulfilled' ? localSettled.value : [];
        const localPending = localRows
          .filter((row) => ['queued', 'syncing', 'failed'].includes(row.status))
          .filter((row) => {
            const created = new Date(row.created_at).getTime();
            return created >= rangeStartMs && created <= rangeEndMs;
          })
          .filter((row) => !activeProjectId || row.field_worker_project_id === activeProjectId)
          .map((row) => mapOfflineSubmissionToUI(row) as Submission);

        const remoteRows = (subsSettled.status === 'fulfilled'
          ? (subsSettled.value.data as Submission[])
          : null) || [];

        const ordered = [...remoteRows, ...localPending].sort(
          (a, b) => (a.entry_number || 0) - (b.entry_number || 0)
        );

        // Private bucket: remote rows need signed URLs before they render or
        // get embedded into PPTX/DOCX. localPending carries blob: previews,
        // which withResolvedPhotos passes through untouched.
        //
        // Signing needs the network, so a failure here must not cost the list.
        try {
          setSubmissions(await withResolvedPhotos(ordered));
        } catch (err) {
          logger.warn('report.photo_signing_unavailable', { error: err });
          setSubmissions(ordered);
        }
      })
      .catch((err) => {
        logger.error('report.load_failed', { error: err });
        toast.error('Could not load report entries.');
      })
      .finally(() => setLoading(false));
  }, [user, refreshKey, rangeStartIso, rangeEndIso, rangeStartMs, rangeEndMs, activeProjectId, projectLoaded]);

  const totalSqFt = Math.round(submissions.reduce((sum, s) => sum + Number(s.sq_feet || 0), 0));
  const isOnline = useOnlineStatus();

  const unsyncedCount = submissions.filter(
    (s) => s.status === 'syncing' || s.status === 'queued'
  ).length;
  const isSyncing = unsyncedCount > 0;
  const hasFailed = submissions.some((s) => s.status === 'failed');

  // "queued" and "syncing" look identical to the worker but need different
  // advice. syncAllPending (src/lib/sync.ts) breaks out of its loop as soon as
  // navigator.onLine is false, so an offline device holds rows in "queued" with
  // nothing actually in progress. Only one of these two states is resolved by
  // waiting; the other needs the worker to get a connection.
  const waitingForNetwork = isSyncing && !isOnline;

  const syncBlockMessage = waitingForNetwork
    ? `${unsyncedCount} ${unsyncedCount === 1 ? 'entry has' : 'entries have'} not reached the server yet, and this device is offline. Connect to the internet so the photos can upload, then download the report.`
    : `${unsyncedCount} ${unsyncedCount === 1 ? 'photo is' : 'photos are'} still uploading. The report will be ready as soon as they finish.`;

  /**
   * One eligibility check for every export path.
   *
   * Returns the reason an export must not happen, or null when it may. Each
   * entrypoint calls this -- PDF, DOCX, PPTX, the photo ZIP and WhatsApp share
   * -- because a block that covers only some of them is not a block. Viewing
   * the entries on this screen is unaffected; what is gated is producing a
   * file that claims the work is verified.
   */
  const exportBlocker = (): string | null => {
    if (submissions.length === 0) return 'No entries to download.';
    if (isSyncing) return syncBlockMessage;
    if (hasFailed) {
      return 'Some entries failed to sync, so the report would be incomplete. Use Retry sync below, then download.';
    }
    return null;
  };

  // exportBlocker closes over `submissions` from the render it was created in.
  // The confirm dialog awaits a network write before generating, and the sync
  // listener can refresh submissions during that await -- so a check made with
  // the original closure would describe state that is already out of date. This
  // ref is reassigned every render, so reading through it after an await sees
  // the latest.
  const exportBlockerRef = useRef(exportBlocker);
  exportBlockerRef.current = exportBlocker;

  /** Guard wrapper so an export cannot be added later without the check. */
  const guardExport = (run: () => void | Promise<void>) => () => {
    const blocked = exportBlocker();
    if (blocked) {
      toast.error(blocked, { duration: 6000 });
      return;
    }
    void run();
  };

  const retrySync = async () => {
    if (!isOnline) {
      toast.error('Still offline. Connect to the internet to retry.');
      return;
    }
    toast.info('Retrying sync…');
    await syncAllPending({ includeFailed: true });
    setRefreshKey((prev) => prev + 1);
  };

  const handleDownloadClick = (type: 'daily' | 'weekly') => {

    // A hard block, not a warning. A report is a claim that the work was done,
    // and it is only worth anything once the photos backing it are on the server
    // where they can be checked against their hashes. A report downloaded before
    // then looks identical to a verified one and is not, and being a file on the
    // worker's device, nothing can correct it afterwards.
    const blocked = exportBlocker();
    if (blocked) {
      toast.error(blocked, { duration: 6000 });
      return;
    }

    openConfirmDialog();
  };

  // Confirmation dialog handlers
  const openConfirmDialog = () => {
    // Use the values already loaded from the page
    setConfirmCounty(projectCounty);
    setConfirmSubcounty(projectSubcounty);
    setConfirmWard(projectWard);
    setConfirmSiteName(projectSiteName);
    setConfirmReportOpen(true);
  };

  const handleConfirmAndGenerateDaily = async () => {
    // Save confirmed values to project
    if (activeProjectId) {
      await supabase.from('field_worker_projects').update({
        county: confirmCounty,
        subcounty: confirmSubcounty,
        ward: confirmWard,
        site_name: confirmSiteName,
      }).eq('id', activeProjectId);
      // Update local state
      setProjectCounty(confirmCounty);
      setProjectSubcounty(confirmSubcounty);
      setProjectWard(confirmWard);
      setProjectSiteName(confirmSiteName);
    }
    // Re-checked here, not only at the button. The await above is a network
    // round trip with the dialog still open, and a sync completing or failing
    // in that window can change whether this report may be produced at all.
    const blocked = exportBlockerRef.current();
    if (blocked) {
      toast.error(blocked, { duration: 6000 });
      return;
    }

    setConfirmReportOpen(false);
    downloadDailyPDF();
  };

  const handleConfirmAndGenerateWeekly = async () => {
    // Save confirmed values to project
    if (activeProjectId) {
      await supabase.from('field_worker_projects').update({
        county: confirmCounty,
        subcounty: confirmSubcounty,
        ward: confirmWard,
        site_name: confirmSiteName,
      }).eq('id', activeProjectId);
      // Update local state
      setProjectCounty(confirmCounty);
      setProjectSubcounty(confirmSubcounty);
      setProjectWard(confirmWard);
      setProjectSiteName(confirmSiteName);
    }
    // Re-checked here, not only at the button. The await above is a network
    // round trip with the dialog still open, and a sync completing or failing
    // in that window can change whether this report may be produced at all.
    const blocked = exportBlockerRef.current();
    if (blocked) {
      toast.error(blocked, { duration: 6000 });
      return;
    }

    setConfirmReportOpen(false);
    downloadWeeklyPDF();
  };

  // Reverse geocode for UI display
  const coords = useMemo(
    () => submissions.map((s) => ({ lat: s.latitude, lng: s.longitude })),
    [submissions]
  );
  const geocodedAddresses = useReverseGeocode(coords);
  /**
   * Re-sign photo URLs at the moment an export runs.
   *
   * `submissions` holds URLs signed when the page loaded, and those expire
   * after SIGNED_URL_TTL_SECONDS. A report page left open longer than that
   * would export with dead links, and the image fetch fails silently --
   * photos would simply be missing from the PDF with no error shown.
   *
   * Cheap to call: a stale signed URL normalises back to its storage path, so
   * still-valid entries come straight from cache and only expired ones are
   * re-signed.
   */
  const exportRows = useCallback(
    async () => withResolvedPhotos(submissions),
    [submissions],
  );

  const buildDailyPdf = useCallback(async (): Promise<{ blob: Blob; fileName: string }> => {
    const rows = await exportRows();
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 12;
    const contentW = pageW - margin * 2;
    const row1H = 18;
    const blockH = 75;
    let y = 14;
    let entriesOnFirstPage = 0;
    const maxEntriesFirstPage = 3;

    // Pre-fetch all geocoded addresses in parallel
    const geocodedAddresses: string[] = await Promise.all(
      rows.map(async (s) => {
        if (s.latitude !== null && s.longitude !== null) {
          return reverseGeocode(s.latitude, s.longitude);
        }
        return s.location_name || '—';
      })
    );

    // Row 1: Report title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('DAILY BRANDING REPORT', margin, y);
    y += 8;
    // Row 2: FieldWorker name (left) | Date (right)
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(field_workerName, margin, y);
    doc.text(format(dailyDate, 'PPP'), pageW - margin, y, { align: 'right' });
    y += 6;
    // Row 3: Total Sq Ft (left) | County, Subcounty, Ward, Site-Name (right)
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(`Total Sq Ft: ${totalSqFt.toLocaleString()}`, margin, y);
    const locationParts = [
      projectCounty ? `County: ${projectCounty}` : null,
      projectSubcounty ? `Subcounty: ${projectSubcounty}` : null,
      projectWard ? `Ward: ${projectWard}` : null,
      projectSiteName ? `Site: ${projectSiteName}` : null,
    ].filter(Boolean).join('  |  ');
    doc.text(locationParts, pageW - margin, y, { align: 'right' });
    y += 8;

    for (let i = 0; i < rows.length; i++) {
      const s = rows[i];
      const isFirstPage = doc.internal.pages.length === 1;
      const canFitMore = isFirstPage 
        ? entriesOnFirstPage < maxEntriesFirstPage 
        : true;
      
      if (!canFitMore || y + blockH > pageH - 15) {
        doc.addPage();
        y = 14;
        if (doc.internal.pages.length === 2) entriesOnFirstPage = 0;
      }
      
      if (doc.internal.pages.length === 1) entriesOnFirstPage++;

      const x = margin;
      const midX = x + contentW / 2;
      const row2Y = y + row1H;
      const imgTop = row2Y + 4;
      const pad = 1;
      const imgBoxW = contentW / 2 - pad * 2;
      const imgBoxH = (y + blockH - pad) - imgTop;

      // Main table border
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.5);
      doc.rect(x, y, contentW, blockH);

      const sqFt = s.length_ft && s.height_ft
        ? `${s.length_ft} by ${s.height_ft}`
        : `${Math.round(Number(s.sq_feet || 0))}`;

      // Symmetrical inline label: value layout
      const labelX = x + 3;
      const midCol = x + contentW / 2 + 3;
      const rightX = x + contentW - 3;

      // Compute fixed value offsets so values align vertically
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      const leftValX = labelX + Math.max(doc.getTextWidth('Phone: '), doc.getTextWidth('Sq Ft: '));
      const rightValX = midCol + Math.max(doc.getTextWidth('Location: '), doc.getTextWidth('Co-ords: '));

      doc.setFontSize(11);
      doc.text(`${s.entry_number}. ${s.shop_name}`, labelX, y + 6);

      doc.setFontSize(10);
      // Row 1: Phone | Location
      doc.setFont('helvetica', 'bold');
      doc.text('Phone: ', labelX, y + 12);
      doc.setFont('helvetica', 'normal');
      doc.text(s.shop_phone || '—', leftValX, y + 12);

      const addr = geocodedAddresses[i];
      doc.setFont('helvetica', 'bold');
      doc.text('Location: ', midCol, y + 12);
      doc.setFont('helvetica', 'normal');
      const locAvailW = rightX - rightValX;
      const addrText = doc.getTextWidth(addr) > locAvailW
        ? doc.splitTextToSize(addr, locAvailW)[0]
        : addr;
      doc.text(addrText, rightValX, y + 12);

      // Row 2: Sq Ft | Co-ords
      doc.setFont('helvetica', 'bold');
      doc.text('Sq Ft: ', labelX, y + 18);
      doc.setFont('helvetica', 'normal');
      doc.text(sqFt, leftValX, y + 18);

      if (s.latitude !== null && s.longitude !== null) {
        doc.setFont('helvetica', 'bold');
        doc.text('Co-ords: ', midCol, y + 18);
        doc.setFont('helvetica', 'normal');
        doc.text(`${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}`, rightValX, y + 18);
      }

      const drawImageContain = (dataUrl: string, boxX: number, boxY: number, boxW: number, boxH: number) => {
        const props = doc.getImageProperties(dataUrl);
        const ratio = Math.min(boxW / props.width, boxH / props.height);
        const drawW = props.width * ratio;
        const drawH = props.height * ratio;
        const offsetX = boxX + (boxW - drawW) / 2;
        const offsetY = boxY + (boxH - drawH) / 2;
        const formatType = dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
        doc.addImage(dataUrl, formatType, offsetX, offsetY, drawW, drawH);
      };

      // Before photo cell
      doc.setDrawColor(140);
      doc.rect(x + pad, imgTop, imgBoxW, imgBoxH);
      if (s.before_photo_url) {
        const beforeB64 = await imageUrlToBase64(s.before_photo_url);
        if (beforeB64) drawImageContain(beforeB64, x + pad, imgTop, imgBoxW, imgBoxH);
      }

      // After photo cell
      doc.rect(midX + pad, imgTop, imgBoxW, imgBoxH);
      if (s.after_photo_url) {
        const afterB64 = await imageUrlToBase64(s.after_photo_url);
        if (afterB64) drawImageContain(afterB64, midX + pad, imgTop, imgBoxW, imgBoxH);
      }

      doc.setTextColor(0);
      y += blockH + 6;
    }

    // Footer
    const now = new Date();
    const footerText = `Generated on ${now.toLocaleDateString('en-GB')}, ${now.toLocaleTimeString('en-GB')} via FieldProof`;
    const totalPages = doc.internal.pages.length - 1;
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(footerText, pageW / 2, pageH - 8, { align: 'center' });
    }
    doc.setTextColor(0);

    return {
      blob: doc.output('blob'),
      fileName: `Daily_Branding_Report_${format(dailyDate, 'yyyy-MM-dd')}.pdf`,
    };
  }, [exportRows, field_workerName, dailyDate, projectCounty, projectSubcounty, projectWard, projectSiteName, totalSqFt]);

  const buildWeeklyPdf = useCallback(async (): Promise<{ blob: Blob; fileName: string }> => {
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 14;
    let y = 20;
    // Row 1: Report title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('WEEKLY BRANDING REPORT', margin, y);
    y += 8;
    // Row 2: FieldWorker name (left) | Date range (right)
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(field_workerName, margin, y);
    doc.text(rangeLabel, pageW - margin, y, { align: 'right' });
    y += 6;
    // Row 3: Total Sq Ft (left) | County, Subcounty, Ward, Site-Name (right)
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(`Total Sq Ft: ${totalSqFt.toLocaleString()}  |  Entries: ${submissions.length}`, margin, y);
    const locationParts = [
      projectCounty ? `County: ${projectCounty}` : null,
      projectSubcounty ? `Subcounty: ${projectSubcounty}` : null,
      projectWard ? `Ward: ${projectWard}` : null,
      projectSiteName ? `Site: ${projectSiteName}` : null,
    ].filter(Boolean).join('  |  ');
    doc.text(locationParts, pageW - margin, y, { align: 'right' });
    y += 4;
    doc.setDrawColor(200);
    doc.line(margin, y, pageW - margin, y);

    const tableData = submissions.map((s) => [
      String(s.entry_number), s.shop_name, s.shop_phone || '—',
      `${Math.round(Number(s.sq_feet))}`,
      [projectCounty, projectSubcounty, projectWard, projectSiteName].filter(Boolean).join(' - ') || '—',
      s.latitude !== null && s.longitude !== null ? `${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}` : '—',
      s.status, new Date(s.created_at).toLocaleDateString(),
    ]);

    autoTable(doc, {
      startY: y + 4,
      head: [['#', 'Outlet Name', 'Phone', 'Sq Ft', 'Location', 'Co-ords', 'Sync', 'Date']],
      body: tableData,
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [41, 128, 185], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [245, 245, 245] },
      columnStyles: { 0: { cellWidth: 8 }, 4: { halign: 'right' } },
    });

    const now = new Date();
    const footerText = `Generated on ${now.toLocaleDateString('en-GB')}, ${now.toLocaleTimeString('en-GB')} via FieldProof`;
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 100;

    // Supervisor / Manager Signature block
    let sigY = finalY + 16;
    const pageH = doc.internal.pageSize.getHeight();
    // Need ~55mm for signature block — add page if needed
    if (sigY + 55 > pageH - 15) {
      doc.addPage();
      sigY = 20;
    }

    const colW = (pageW - margin * 2) / 2;
    const leftX = margin;
    const rightX = margin + colW + 4;

    // Supervisor column
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0);
    doc.text('Sales Executive', leftX, sigY);
    doc.setDrawColor(180);
    doc.line(leftX, sigY + 2, leftX + colW - 8, sigY + 2);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Name: ${projectSupervisorName || '___________________'}`, leftX, sigY + 10);
    doc.text('Signature:', leftX, sigY + 20);
    doc.setDrawColor(160);
    doc.setLineDashPattern([2, 2], 0);
    doc.line(leftX + 20, sigY + 20, leftX + colW - 8, sigY + 20);
    doc.line(leftX + 20, sigY + 35, leftX + colW - 8, sigY + 35); // signature space
    doc.setLineDashPattern([], 0);
    doc.text('Date: ____________________', leftX, sigY + 45);

    // Manager column
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Zonal Sales Manager', rightX, sigY);
    doc.setDrawColor(180);
    doc.line(rightX, sigY + 2, rightX + colW - 8, sigY + 2);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Name: ${projectManagerName || '___________________'}`, rightX, sigY + 10);
    doc.text('Signature:', rightX, sigY + 20);
    doc.setDrawColor(160);
    doc.setLineDashPattern([2, 2], 0);
    doc.line(rightX + 20, sigY + 20, rightX + colW - 8, sigY + 20);
    doc.line(rightX + 20, sigY + 35, rightX + colW - 8, sigY + 35);
    doc.setLineDashPattern([], 0);
    doc.text('Date: ____________________', rightX, sigY + 45);

    // Footer
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text(footerText, pageW / 2, sigY + 55, { align: 'center' });

    return {
      blob: doc.output('blob'),
      fileName: `Weekly_Branding_Report_${format(weekStart, 'yyyy-MM-dd')}.pdf`,
    };
  }, [submissions, field_workerName, rangeLabel, totalSqFt, weekStart, projectCounty, projectSubcounty, projectWard, projectSiteName, projectSupervisorName, projectManagerName]);

  const buildWeeklyPptx = useCallback(async (): Promise<{ blob: Blob; fileName: string }> => {
    const blob = await generatePhotoPptx(await exportRows(), field_workerName, rangeLabel);
    return {
      blob,
      fileName: `Weekly_Photos_${format(weekStart, 'yyyy-MM-dd')}.pptx`,
    };
  }, [field_workerName, rangeLabel, weekStart, exportRows]);

  // --- Daily PDF ---
  const downloadDailyPDF = useCallback(async () => {
    setGenerating('daily-pdf');
    try {
      toast.info('Generating Daily PDF…');
      const { blob, fileName } = await buildDailyPdf();
      downloadBlob(blob, fileName);
      toast.success('Daily PDF downloaded!');
    } catch (err) {
      logger.error('report.daily_pdf_failed', { error: err });
      toast.error('Failed to generate Daily PDF');
    } finally {
      setGenerating(null);
    }
  }, [buildDailyPdf]);

  // --- Weekly PDF ---
  const downloadWeeklyPDF = useCallback(async () => {
    setGenerating('pdf');
    try {
      const { blob, fileName } = await buildWeeklyPdf();
      downloadBlob(blob, fileName);
      toast.success('PDF downloaded!');
    } catch (err) {
      logger.error('report.pdf_failed', { error: err });
      toast.error('Failed to generate report');
    } finally {
      setGenerating(null);
    }
  }, [buildWeeklyPdf]);

  // --- Weekly PPTX ---
  const downloadWeeklyPptx = useCallback(async () => {
    setGenerating('pptx');
    try {
      toast.info('Generating PPTX…');
      const { blob, fileName } = await buildWeeklyPptx();
      downloadBlob(blob, fileName);
      toast.success('PPTX downloaded!');
    } catch (err) {
      logger.error('report.pptx_failed', { error: err });
      toast.error('Failed to generate PPTX');
    } finally {
      setGenerating(null);
    }
  }, [buildWeeklyPptx]);

  // --- Daily DOCX ---
  const downloadDailyDocx = useCallback(async () => {
    setGenerating('docx');
    try {
      toast.info('Generating DOCX…');
      const submissionsForDocx = (await exportRows()).map(s => ({
        entry_number: s.entry_number,
        shop_name: s.shop_name,
        shop_phone: s.shop_phone,
        length_ft: s.length_ft,
        height_ft: s.height_ft,
        sq_feet: s.sq_feet,
        latitude: s.latitude,
        longitude: s.longitude,
        before_photo_url: s.before_photo_url,
        after_photo_url: s.after_photo_url,
      }));
      const area = [projectCounty, projectSubcounty, projectWard, projectSiteName].filter(Boolean).join(' - ');
      const blob = await generateDailyDocx(submissionsForDocx, area, field_workerName, format(dailyDate, 'PPP'));
      downloadBlob(blob, `Daily_Branding_Report_${format(dailyDate, 'yyyy-MM-dd')}.docx`);
      toast.success('DOCX downloaded!');
    } catch (err) {
      logger.error('report.docx_failed', { error: err });
      toast.error('Failed to generate DOCX');
    } finally {
      setGenerating(null);
    }
  }, [field_workerName, dailyDate, projectCounty, projectSubcounty, projectWard, projectSiteName, exportRows]);

  // --- WhatsApp file share ---
  const shareViaWhatsApp = useCallback(async () => {
    setGenerating('share');
    try {
      const files: File[] = [];

      if (tab === 'daily') {
        const { blob, fileName } = await buildDailyPdf();
        files.push(new File([blob], fileName, { type: 'application/pdf' }));
      } else {
        const [{ blob: pdfBlob, fileName: pdfName }, { blob: pptBlob, fileName: pptName }] = await Promise.all([
          buildWeeklyPdf(),
          buildWeeklyPptx(),
        ]);
        files.push(new File([pdfBlob], pdfName, { type: 'application/pdf' }));
        files.push(new File([pptBlob], pptName, { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));
      }

      const shareData: ShareData = {
        files,
        title: tab === 'daily' ? 'Daily Branding Report' : 'Weekly Branding Report',
      };

      if (navigator.share && navigator.canShare?.({ files })) {
        await navigator.share(shareData);
        toast.success('Report shared successfully.');
      } else {
        files.forEach((file) => downloadBlob(file, file.name));
        toast.error('Direct WhatsApp file share is not supported on this device. Files were downloaded — please attach them in WhatsApp.');
      }

      setSharePreviewOpen(false);
    } catch (err) {
      if (!(err instanceof Error) || err.name !== 'AbortError') {
        logger.error('report.share_failed', { error: err });
        toast.error('Could not share report files.');
      }
    } finally {
      setGenerating(null);
    }
  }, [tab, buildDailyPdf, buildWeeklyPdf, buildWeeklyPptx]);

  // --- ZIP Archive ---
  const downloadPhotosZip = useCallback(async () => {
    setGenerating('zip');
    try {
      toast.info('Zipping photos...');
      const zip = new JSZip();

      // Create folders in chronological order with 0-padded entry numbers
      const promises = (await exportRows()).map(async (s) => {
        const paddedNum = String(s.entry_number).padStart(3, '0');
        const folderName = `${paddedNum}_${s.shop_name.replace(/[^a-zA-Z0-9 -]/g, '').trim()}`;
        const folder = zip.folder(folderName);
        if (!folder) return;

        if (s.before_photo_url) {
          const b64 = await imageUrlToBase64(s.before_photo_url);
          if (b64) {
            const base64Data = b64.split(',')[1];
            folder.file('Before.jpg', base64Data, { base64: true });
          }
        }

        if (s.after_photo_url) {
          const b64 = await imageUrlToBase64(s.after_photo_url);
          if (b64) {
            const base64Data = b64.split(',')[1];
            folder.file('After.jpg', base64Data, { base64: true });
          }
        }
      });

      await Promise.all(promises);

      const blob = await zip.generateAsync({ type: 'blob' });
      const safeFieldWorkerName = field_workerName.replace(/[^a-zA-Z0-9]/g, '_');
      downloadBlob(blob, `${safeFieldWorkerName}_Photos_${tab}_${format(tab === 'daily' ? dailyDate : weekStart, 'yyyy-MM-dd')}.zip`);
      toast.success('ZIP downloaded!');
    } catch (err) {
      logger.error('report.zip_failed', { error: err });
      toast.error('Failed to generate ZIP overview');
    } finally {
      setGenerating(null);
    }
  }, [tab, dailyDate, weekStart, exportRows, field_workerName]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Reports</h1>

        {editingLocation && (
          <div className="flex items-end gap-2 bg-muted/50 border rounded-lg p-2">
            <div className="space-y-1">
              <Label className="text-[10px] font-bold text-muted-foreground">County</Label>
              <Input className="h-7 text-xs w-24" value={editCounty} onChange={(e) => setEditCounty(e.target.value)} placeholder="County" />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-bold text-muted-foreground">Subcounty</Label>
              <Input className="h-7 text-xs w-24" value={editSubcounty} onChange={(e) => setEditSubcounty(e.target.value)} placeholder="Subcounty" />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-bold text-muted-foreground">Ward</Label>
              <Input className="h-7 text-xs w-24" value={editWard} onChange={(e) => setEditWard(e.target.value)} placeholder="Ward" />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-bold text-muted-foreground">Site</Label>
              <Input className="h-7 text-xs w-24" value={editSiteName} onChange={(e) => setEditSiteName(e.target.value)} placeholder="Site name" />
            </div>
            <Button size="icon" variant="ghost" className="h-7 w-7 text-primary" onClick={saveLocation} disabled={savingLocation}>
              {savingLocation ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" onClick={() => setEditingLocation(false)} disabled={savingLocation}>
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        )}
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'daily' | 'weekly')}>
        {/* Tab switcher + inline date filters */}
        <div className="flex items-center gap-2">
          <TabsList className="grid grid-cols-2 shrink-0">
            <TabsTrigger value="daily">Daily</TabsTrigger>
            <TabsTrigger value="weekly">Weekly</TabsTrigger>
          </TabsList>

          {/* Daily date filter */}
          {tab === 'daily' && (
            <div className="flex items-center gap-1 flex-1">
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setDailyDate((d) => { const n = new Date(d); n.setDate(n.getDate() - 1); return n; })}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-1.5 h-8 flex-1 text-xs px-2">
                    <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
                    {format(dailyDate, 'dd MMM yyyy')}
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

          {/* Weekly date filter */}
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

        <TabsContent value="daily" className="space-y-4 mt-3" />
        <TabsContent value="weekly" className="space-y-4 mt-3" />
      </Tabs>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent className="p-5 text-center">
            <p className="text-4xl font-bold text-primary">{submissions.length}</p>
            <p className="text-base text-muted-foreground mt-1">
              Total Outlets{projectName ? ` - ${projectName}` : ''}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 text-center">
            <p className="text-4xl font-bold text-primary">{totalSqFt.toLocaleString()}</p>
            <p className="text-base text-muted-foreground mt-1">
              Total Sq Ft{projectName ? ` - ${projectName}` : ''}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Submissions list */}
      {submissions.length === 0 ? (
        !online ? (
          /* ── Offline empty state ── */
          <Card className="border-dashed border-2 border-muted">
            <CardContent className="p-8 flex flex-col items-center text-center gap-3">
              <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center">
                <WifiOff className="w-7 h-7 text-muted-foreground" />
              </div>
              <div>
                <p className="font-semibold text-base">You're offline</p>
                <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                  Entries you submitted today are safely saved on this device.<br />
                  They'll appear here once your connection is restored.
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted rounded-full px-3 py-1.5 mt-1">
                <RefreshCw className="w-3 h-3" />
                Auto-syncs when you're back online
              </div>
            </CardContent>
          </Card>
        ) : (
          /* ── Online empty state ── */
          <Card>
            <CardContent className="p-8 text-center text-muted-foreground">
              <FileText className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p className="font-medium">No entries for this {tab === 'daily' ? 'date' : 'period'}</p>
              <p className="text-xs mt-1">Submit jobs from the home screen to see them here.</p>
            </CardContent>
          </Card>
        )
      ) : (
        <>
          <div className="space-y-4">
            {submissions.map((s, i) => (
              <Card key={s.id}>
                <CardContent className="p-4 space-y-3">
                  {/* Header: number + name */}
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-lg leading-tight">
                      {s.entry_number}. {s.shop_name}
                    </h3>
                    <Badge variant="secondary" className="text-sm shrink-0">
                      {new Date(s.created_at).toLocaleDateString()}
                    </Badge>
                  </div>

                  {/* Details grid: 2x2 with inline label: value */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-base">
                    <p><span className="font-bold text-muted-foreground">Phone: </span><span className="font-medium">{s.shop_phone || '—'}</span></p>
                    <p className="truncate"><span className="font-bold text-muted-foreground">Location: </span><span className="font-medium">{geocodedAddresses[i] || s.location_name || '—'}</span></p>
                    <p><span className="font-bold text-muted-foreground">Sq Ft: </span><span className="font-medium">{s.length_ft && s.height_ft ? `${s.length_ft} by ${s.height_ft}` : Math.round(Number(s.sq_feet))}</span></p>
                    <p><span className="font-bold text-muted-foreground">Co-ords: </span><span className="font-medium font-mono text-sm">{s.latitude !== null && s.longitude !== null ? `${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}` : '—'}</span></p>
                  </div>

                  {/* Photos */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      {s.before_photo_url ? (
                        <img src={s.before_photo_url} alt={`Before photo of ${s.shop_name}`} className="rounded-md border aspect-[4/3] object-contain bg-muted w-full" />
                      ) : (
                        <div className="rounded-md border aspect-[4/3] bg-muted flex items-center justify-center text-sm text-muted-foreground">No photo</div>
                      )}
                    </div>
                    <div>
                      {s.after_photo_url ? (
                        <img src={s.after_photo_url} alt={`After photo of ${s.shop_name}`} className="rounded-md border aspect-[4/3] object-contain bg-muted w-full" />
                      ) : (
                        <div className="rounded-md border aspect-[4/3] bg-muted flex items-center justify-center text-sm text-muted-foreground">No photo</div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>



          {/* Sync Progress Banner */}
          <div className="space-y-3 pt-2">
            {tab === 'daily' && (
              <>
                {isSyncing && (
                  <div className="bg-blue-50 border border-blue-200 text-blue-700 text-sm px-4 py-3 rounded-lg flex gap-3 mb-3">
                    <Loader2 className="w-5 h-5 shrink-0 animate-spin text-blue-500" />
                    <div className="space-y-1">
                      <p className="font-semibold">Syncing Photos...</p>
                      <p className="text-xs opacity-90">{syncBlockMessage}</p>
                    </div>
                  </div>
                )}
                {hasFailed && (
                  <div className="bg-amber-50 border border-amber-200 text-amber-700 text-sm px-4 py-3 rounded-lg flex gap-3 mb-3">
                    <WifiOff className="w-5 h-5 shrink-0 text-amber-500" />
                    <div className="space-y-1">
                      <p className="font-semibold">Sync Error</p>
                      <p className="text-xs opacity-90">These entries are not on the server, so the report would be incomplete.</p>
                      <button
                        type="button"
                        onClick={() => void retrySync()}
                        className="mt-1 text-xs font-semibold underline underline-offset-2 hover:opacity-80 touch-target px-0"
                      >
                        Retry sync
                      </button>
                    </div>
                  </div>
                )}
                <Button
                  onClick={() => handleDownloadClick('daily')}
                  disabled={!!generating || submissions.length === 0}
                  className="w-full h-14 text-base font-semibold"
                >
                  {generating === 'daily-pdf' ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <FileDown className="w-5 h-5 mr-2" />}
                  {generating === 'daily-pdf' ? 'Generating…' : 
                   isSyncing ? 'Download Daily Report (Syncing...)' :
                   hasFailed ? 'Download Daily Report (Sync Error)' :
                   'Download Daily Report (.pdf)'}
                </Button>
                <Button
                  variant="outline"
                  onClick={guardExport(downloadDailyDocx)}
                  disabled={!!generating || submissions.length === 0}
                  className="w-full h-12 text-base"
                >
                  {generating === 'docx' ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <FileDown className="w-5 h-5 mr-2" />}
                  {generating === 'docx' ? 'Generating…' : 
                   isSyncing ? 'Download Daily Report (Syncing...)' :
                   hasFailed ? 'Download Daily Report (Sync Error)' :
                   'Download Daily Report (.docx)'}
                </Button>
                <Button
                  variant="outline"
                  onClick={guardExport(downloadPhotosZip)}
                  disabled={!!generating}
                  className="w-full h-12 text-base border-primary/50 text-primary hover:bg-primary/5 hover:text-primary"
                >
                  {generating === 'zip' ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Archive className="w-5 h-5 mr-2" />}
                  {generating === 'zip' ? 'Zipping Photos…' : 'Download Raw Photos (.zip)'}
                </Button>
              </>
            )}

            {tab === 'weekly' && (
              <>
                {isSyncing && (
                  <div className="bg-blue-50 border border-blue-200 text-blue-700 text-sm px-4 py-3 rounded-lg flex gap-3 mb-3">
                    <Loader2 className="w-5 h-5 shrink-0 animate-spin text-blue-500" />
                    <div className="space-y-1">
                      <p className="font-semibold">Syncing Weekly Data...</p>
                      <p className="text-xs opacity-90">{syncBlockMessage}</p>
                    </div>
                  </div>
                )}
                {hasFailed && (
                  <div className="bg-amber-50 border border-amber-200 text-amber-700 text-sm px-4 py-3 rounded-lg flex gap-3 mb-3">
                    <WifiOff className="w-5 h-5 shrink-0 text-amber-500" />
                    <div className="space-y-1">
                      <p className="font-semibold">Sync Issue</p>
                      <p className="text-xs opacity-90">These entries are not on the server, so the report would be incomplete.</p>
                      <button
                        type="button"
                        onClick={() => void retrySync()}
                        className="mt-1 text-xs font-semibold underline underline-offset-2 hover:opacity-80 touch-target px-0"
                      >
                        Retry sync
                      </button>
                    </div>
                  </div>
                )}
                <Button
                  onClick={() => handleDownloadClick('weekly')}
                  disabled={!!generating || submissions.length === 0}
                  className="w-full h-14 text-base font-semibold"
                >
                  {generating === 'pdf' ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Download className="w-5 h-5 mr-2" />}
                  {generating === 'pdf' ? 'Generating…' : 
                   isSyncing ? 'Download Weekly Report (Syncing...)' :
                   hasFailed ? 'Download Weekly Report (Sync Error)' :
                   'Download Weekly Report (.pdf)'}
                </Button>
                <Button
                  variant="outline"
                  onClick={guardExport(downloadWeeklyPptx)}
                  disabled={!!generating || submissions.length === 0}
                  className="w-full h-12 text-base"
                >
                  {generating === 'pptx' ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Download className="w-5 h-5 mr-2" />}
                  {generating === 'pptx' ? 'Generating…' : 
                   isSyncing ? 'Download Weekly Photos (Syncing...)' :
                   'Download Weekly Photos (.pptx)'}
                </Button>
                <Button
                  variant="outline"
                  onClick={guardExport(downloadPhotosZip)}
                  disabled={!!generating}
                  className="w-full h-12 text-base border-primary/50 text-primary hover:bg-primary/5 hover:text-primary"
                >
                  {generating === 'zip' ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Archive className="w-5 h-5 mr-2" />}
                  {generating === 'zip' ? 'Zipping Photos…' : 'Download Raw Photos (.zip)'}
                </Button>
              </>
            )}

            <Button
              variant="outline"
              onClick={guardExport(() => setSharePreviewOpen(true))}
              disabled={!!generating}
              className="w-full h-12 text-base"
            >
              <Share2 className="w-5 h-5 mr-2" />
              Preview & Share via WhatsApp
            </Button>
          </div>

          <Dialog open={sharePreviewOpen} onOpenChange={setSharePreviewOpen}>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>{tab === 'daily' ? 'Preview Daily Branding Report' : 'Preview Weekly Branding Report + PPT'}</DialogTitle>
                <DialogDescription>
                  Countercheck this summary before sending to your WhatsApp group.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
                <Card>
                  <CardContent className="p-3 text-sm space-y-1">
                    <p><span className="font-semibold">FieldWorker:</span> {field_workerName}</p>
                    <p><span className="font-semibold">Range:</span> {rangeLabel}</p>
                    {tab === 'daily' && <p><span className="font-semibold">Area:</span> {areaInput || field_workerRegion || 'N/A'}</p>}
                    <p><span className="font-semibold">Outlets:</span> {submissions.length}</p>
                    <p><span className="font-semibold">Total Sq Ft:</span> {totalSqFt.toLocaleString()}</p>
                    {tab === 'weekly' && <p><span className="font-semibold">Weekly files:</span> PDF summary + PPT photos</p>}
                  </CardContent>
                </Card>

                <div className="space-y-2">
                  {submissions.slice(0, 6).map((s, idx) => (
                    <Card key={`preview-${s.id}`}>
                      <CardContent className="p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-base">{s.entry_number}. {s.shop_name}</h4>
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                          <div><span className="text-muted-foreground font-bold">Phone:</span> {s.shop_phone || '—'}</div>
                          <div><span className="text-muted-foreground font-bold">Location:</span> {[projectCounty, projectSubcounty, projectWard, projectSiteName].filter(Boolean).join(' - ') || '—'}</div>
                          <div><span className="text-muted-foreground font-bold">Sq Ft:</span> {s.length_ft && s.height_ft ? `${s.length_ft} by ${s.height_ft}` : Math.round(Number(s.sq_feet))}</div>
                          <div><span className="text-muted-foreground font-bold">Co-ords:</span> {s.latitude !== null && s.longitude !== null ? `${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}` : '—'}</div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            {s.before_photo_url ? (
                              <img src={s.before_photo_url} alt={`Before photo of ${s.shop_name}`} className="rounded-md border aspect-[4/3] object-contain bg-muted w-full" loading="lazy" />
                            ) : (
                              <div className="rounded-md border aspect-[4/3] bg-muted flex items-center justify-center text-sm text-muted-foreground">No photo</div>
                            )}
                          </div>
                          <div>
                            {s.after_photo_url ? (
                              <img src={s.after_photo_url} alt={`After photo of ${s.shop_name}`} className="rounded-md border aspect-[4/3] object-contain bg-muted w-full" loading="lazy" />
                            ) : (
                              <div className="rounded-md border aspect-[4/3] bg-muted flex items-center justify-center text-sm text-muted-foreground">No photo</div>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                {submissions.length > 6 && (
                  <p className="text-sm text-muted-foreground text-center">+ {submissions.length - 6} more outlet(s) in this report</p>
                )}

                {/* Supervisor / Manager Signature Preview — Weekly only */}
                {tab === 'weekly' && (
                  <Card className="border-dashed">
                    <CardContent className="p-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <h4 className="font-bold text-sm border-b pb-1">Sales Executive</h4>
                          <p className="text-sm"><span className="text-muted-foreground font-bold">Name:</span> {projectSupervisorName || <span className="italic text-destructive/60">Not set</span>}</p>
                          <p className="text-sm"><span className="text-muted-foreground font-bold">Signature:</span> <span className="inline-block w-20 border-b border-dashed border-muted-foreground/40">&nbsp;</span></p>
                          <p className="text-sm"><span className="text-muted-foreground font-bold">Date:</span> <span className="inline-block w-20 border-b border-dashed border-muted-foreground/40">&nbsp;</span></p>
                        </div>
                        <div className="space-y-2">
                          <h4 className="font-bold text-sm border-b pb-1">Zonal Sales Manager</h4>
                          <p className="text-sm"><span className="text-muted-foreground font-bold">Name:</span> {projectManagerName || <span className="italic text-destructive/60">Not set</span>}</p>
                          <p className="text-sm"><span className="text-muted-foreground font-bold">Signature:</span> <span className="inline-block w-20 border-b border-dashed border-muted-foreground/40">&nbsp;</span></p>
                          <p className="text-sm"><span className="text-muted-foreground font-bold">Date:</span> <span className="inline-block w-20 border-b border-dashed border-muted-foreground/40">&nbsp;</span></p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>

              <DialogFooter>
                <Button
                  onClick={guardExport(shareViaWhatsApp)}
                  disabled={generating === 'share'}
                  className="w-full sm:w-auto"
                >
                  {generating === 'share' ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Share2 className="w-4 h-4 mr-2" />}
                  {generating === 'share' ? 'Preparing files…' : 'Share Files to WhatsApp'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Confirmation Dialog for Report Details */}
          <Dialog open={confirmReportOpen} onOpenChange={setConfirmReportOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Confirm Report Details</DialogTitle>
                <DialogDescription>
                  Please confirm these details are correct before generating the report. Only the Project Name cannot be changed.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label>Project Name (Cannot Change)</Label>
                  <Input value={projectName} disabled className="bg-muted" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>County</Label>
                    <Input 
                      value={confirmCounty} 
                      onChange={(e) => setConfirmCounty(e.target.value)}
                      placeholder="e.g. Nairobi"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Subcounty</Label>
                    <Input 
                      value={confirmSubcounty} 
                      onChange={(e) => setConfirmSubcounty(e.target.value)}
                      placeholder="e.g. Rongai"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Ward</Label>
                    <Input 
                      value={confirmWard} 
                      onChange={(e) => setConfirmWard(e.target.value)}
                      placeholder="e.g. Mosop"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Site Name</Label>
                    <Input 
                      value={confirmSiteName} 
                      onChange={(e) => setConfirmSiteName(e.target.value)}
                      placeholder="e.g. Airtel Site 7"
                    />
                  </div>
                </div>

                <div className="bg-muted p-3 rounded-lg text-sm">
                  <p className="font-semibold">Summary:</p>
                  <p className="text-muted-foreground">
                    {submissions.length} outlet(s) · {totalSqFt.toLocaleString()} sq ft
                  </p>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirmReportOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={tab === 'daily' ? handleConfirmAndGenerateDaily : handleConfirmAndGenerateWeekly}>
                  Confirm & Generate
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
};

export default FieldWorkerReport;
