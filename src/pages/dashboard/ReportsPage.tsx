import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { FileText, FileSpreadsheet, Presentation, Loader2, Download } from 'lucide-react';
import { fetchReportData } from '@/lib/report-data';
import { generatePDF } from '@/lib/report-pdf';
import { generateExcel } from '@/lib/report-excel';
import { generatePPTX } from '@/lib/report-pptx';
import { withResolvedPhotos } from '@/lib/photo-urls';

const ReportsPage = () => {
  const { user } = useAuth();

  // Filters
  const [projects, setProjects] = useState<any[]>([]);
  const [regions, setRegions] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedRegion, setSelectedRegion] = useState('');
  const [selectedAllocation, setSelectedAllocation] = useState('');
  const [weekStart, setWeekStart] = useState('');
  const [weekEnd, setWeekEnd] = useState('');

  // State
  const [generating, setGenerating] = useState<'pdf' | 'excel' | 'pptx' | null>(null);
  const [previewData, setPreviewData] = useState<any>(null);

  // Load projects
  useEffect(() => {
    supabase.from('projects').select('id, name').then(({ data }) => setProjects(data || []));

    // Default week: current week
    const now = new Date();
    const dayOfWeek = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    setWeekStart(monday.toISOString().split('T')[0]);
    setWeekEnd(sunday.toISOString().split('T')[0]);
  }, []);

  // Load regions when project changes
  useEffect(() => {
    if (!selectedProject) { setRegions([]); return; }
    supabase
      .from('regions')
      .select('id, name')
      .eq('project_id', selectedProject)
      .then(({ data }) => {
        setRegions(data || []);
        setSelectedRegion('');
        setSelectedAllocation('');
      });
  }, [selectedProject]);

  // Load allocations when region changes
  useEffect(() => {
    if (!selectedRegion) { setAllocations([]); return; }
    supabase
      .from('allocations')
      .select('id, field_worker_id, profiles!allocations_field_worker_id_fkey(full_name)')
      .eq('region_id', selectedRegion)
      .then(async ({ data, error }) => {
        // Fallback: if FK join fails, manually get profiles
        if (error || !data) {
          const { data: allocs } = await supabase
            .from('allocations')
            .select('id, field_worker_id')
            .eq('region_id', selectedRegion);

          if (allocs?.length) {
            const pIds = [...new Set(allocs.map((a) => a.field_worker_id))];
            const { data: profiles } = await supabase
              .from('profiles')
              .select('user_id, full_name')
              .in('user_id', pIds);

            const profMap = new Map(profiles?.map((p) => [p.user_id, p.full_name]) || []);
            setAllocations(
              allocs.map((a) => ({
                ...a,
                field_worker_name: profMap.get(a.field_worker_id) || 'Unknown',
              }))
            );
          } else {
            setAllocations([]);
          }
        } else {
          setAllocations(
            data.map((a: any) => ({
              ...a,
              field_worker_name: a.profiles?.full_name || 'Unknown',
            }))
          );
        }
        setSelectedAllocation('');
      });
  }, [selectedRegion]);

  const canGenerate = selectedAllocation && weekStart && weekEnd;

  const handlePreview = async () => {
    if (!canGenerate) return;
    setGenerating('pdf'); // reuse for loading
    try {
      const data = await fetchReportData(selectedAllocation, weekStart, weekEnd);
      setPreviewData(data);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setGenerating(null);
    }
  };

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerate = async (format: 'pdf' | 'excel' | 'pptx') => {
    if (!previewData) return;
    setGenerating(format);

    try {
      let blob: Blob;
      let filename: string;
      const baseName = `BrandTrack_${previewData.field_workerName.replace(/\s+/g, '_')}_${previewData.weekStart}`;

      // previewData was signed when the preview loaded. Signed URLs expire
      // after SIGNED_URL_TTL_SECONDS, so a preview left open longer than that
      // would generate a report with dead image links -- and the failure is
      // silent, since imageUrlToBase64 returns null and the builder simply
      // omits the photo. Re-resolve at generation time; unexpired entries come
      // straight from cache.
      const report = {
        ...previewData,
        submissions: await withResolvedPhotos(previewData.submissions ?? []),
      };

      if (format === 'pdf') {
        blob = await generatePDF(report);
        filename = `${baseName}.pdf`;

        {
          // The generated PDF used to be uploaded to storage here. That upload
          // was removed: weekly_reports has no column to hold a report file
          // (only supervisor_signed_url and manager_signed_url, which are
          // signatures), nothing read it back, and the getPublicUrl result was
          // computed and discarded. Every report generation wrote a file that
          // nothing could ever retrieve, and paid storage for it forever.
          // Archiving reports properly is a feature, tracked separately.
          //
          // The upsert below is the part that does real work -- it creates the
          // weekly_reports row that the approval screens read.
          await supabase.from('weekly_reports').upsert(
            {
              allocation_id: selectedAllocation,
              week_start: previewData.weekStart,
              week_end: previewData.weekEnd,
              total_sq_feet: previewData.totalSqFt,
              status: 'draft',
            },
            { onConflict: 'allocation_id,week_start' }
          );
        }
      } else if (format === 'excel') {
        blob = generateExcel(report);
        filename = `${baseName}.xlsx`;
      } else {
        blob = await generatePPTX(report);
        filename = `${baseName}.pptx`;
      }

      downloadBlob(blob!, filename!);
      toast.success(`${format.toUpperCase()} downloaded`);
    } catch (err: any) {
      toast.error(`Failed to generate: ${err.message}`);
    } finally {
      setGenerating(null);
    }
  };

  const selectClass = 'w-full h-12 rounded-lg border border-input bg-background px-3 text-base';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Weekly Report Generator</h1>
        <p className="text-muted-foreground">Generate PDF, Excel, or PowerPoint reports</p>
      </div>

      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Project *</Label>
              <select className={selectClass} value={selectedProject} onChange={(e) => setSelectedProject(e.target.value)}>
                <option value="">Select project…</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label>Region *</Label>
              <select className={selectClass} value={selectedRegion} onChange={(e) => setSelectedRegion(e.target.value)} disabled={!selectedProject}>
                <option value="">Select region…</option>
                {regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label>FieldWorker *</Label>
              <select className={selectClass} value={selectedAllocation} onChange={(e) => setSelectedAllocation(e.target.value)} disabled={!selectedRegion}>
                <option value="">Select field_worker…</option>
                {allocations.map((a: any) => <option key={a.id} value={a.id}>{a.field_worker_name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label>Week Start</Label>
              <input type="date" className={selectClass} value={weekStart} onChange={(e) => setWeekStart(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Week End</Label>
              <input type="date" className={selectClass} value={weekEnd} onChange={(e) => setWeekEnd(e.target.value)} />
            </div>
            <div className="flex items-end">
              <Button className="w-full h-12" disabled={!canGenerate || !!generating} onClick={handlePreview}>
                {generating && !previewData ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Load Report Data
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {previewData && (
        <>
          {/* Preview summary */}
          <Card>
            <CardContent className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div>
                  <h2 className="text-lg font-semibold">{previewData.field_workerName}</h2>
                  <p className="text-sm text-muted-foreground">
                    {previewData.regionName} · {previewData.projectName}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Badge variant="secondary">{previewData.submissions.length} entries</Badge>
                  <Badge>{previewData.totalSqFt.toLocaleString()} sq ft</Badge>
                </div>
              </div>

              {/* Submissions table */}
              <div className="overflow-x-auto border rounded-lg">
                <table className="w-full text-sm">
                  <thead className="bg-muted">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">#</th>
                      <th className="text-left px-3 py-2 font-medium">Shop</th>
                      <th className="text-left px-3 py-2 font-medium">Phone</th>
                      <th className="text-right px-3 py-2 font-medium">Sq Ft</th>
                      <th className="text-left px-3 py-2 font-medium">Date</th>
                      <th className="text-left px-3 py-2 font-medium">Photos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {previewData.submissions.map((s: any) => (
                      <tr key={s.id}>
                        <td className="px-3 py-2 font-mono text-xs">{s.entry_number}</td>
                        <td className="px-3 py-2 font-medium">{s.shop_name}</td>
                        <td className="px-3 py-2 text-muted-foreground">{s.shop_phone || '—'}</td>
                        <td className="px-3 py-2 text-right">{s.sq_feet}</td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {s.captured_at ? new Date(s.captured_at).toLocaleDateString() : '—'}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1">
                            {s.before_photo_url && (
                              <img src={s.before_photo_url} alt="Before" className="w-8 h-8 rounded object-cover" />
                            )}
                            {s.after_photo_url && (
                              <img src={s.after_photo_url} alt="After" className="w-8 h-8 rounded object-cover" />
                            )}
                            {!s.before_photo_url && !s.after_photo_url && (
                              <span className="text-xs text-muted-foreground">None</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Export buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Button
              className="h-14 text-base"
              variant="default"
              disabled={!!generating}
              onClick={() => handleGenerate('pdf')}
            >
              {generating === 'pdf' ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <FileText className="w-5 h-5 mr-2" />}
              Download PDF
            </Button>
            <Button
              className="h-14 text-base"
              variant="secondary"
              disabled={!!generating}
              onClick={() => handleGenerate('excel')}
            >
              {generating === 'excel' ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <FileSpreadsheet className="w-5 h-5 mr-2" />}
              Download Excel
            </Button>
            <Button
              className="h-14 text-base"
              variant="outline"
              disabled={!!generating}
              onClick={() => handleGenerate('pptx')}
            >
              {generating === 'pptx' ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Presentation className="w-5 h-5 mr-2" />}
              Download PowerPoint
            </Button>
          </div>
        </>
      )}

      {previewData && previewData.submissions.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            No submissions found for this field_worker in the selected week.
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ReportsPage;
