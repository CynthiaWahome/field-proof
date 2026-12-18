import { supabase } from '@/integrations/supabase/client';
import { RETRY_DELAY_MS } from './constants';
import { withResolvedPhotos } from './photo-urls';
import { logger } from '@/lib/logger';

export interface ReportSubmission {
  id: string;
  shop_name: string;
  shop_phone: string | null;
  sq_feet: number;
  before_photo_url: string | null;
  after_photo_url: string | null;
  latitude: number | null;
  longitude: number | null;
  captured_at: string | null;
  entry_number: number;
  status: string;
}

export interface ReportData {
  projectName: string;
  regionName: string;
  field_workerName: string;
  weekStart: string;
  weekEnd: string;
  submissions: ReportSubmission[];
  totalSqFt: number;
}

export async function fetchReportData(
  allocationId: string,
  weekStart: string,
  weekEnd: string
): Promise<ReportData> {
  // Get allocation with region + field_worker
  const { data: alloc } = await supabase
    .from('allocations')
    .select('id, field_worker_id, regions(name, project_id, projects(name))')
    .eq('id', allocationId)
    .single();

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('user_id', alloc?.field_worker_id || '')
    .single();

  // Get submissions for the week
  const { data: subs } = await supabase
    .from('submissions')
    .select('id, shop_name, shop_phone, sq_feet, before_photo_url, after_photo_url, latitude, longitude, captured_at, entry_number, status')
    .eq('allocation_id', allocationId)
    .gte('captured_at', weekStart)
    .lte('captured_at', weekEnd + 'T23:59:59')
    .order('entry_number', { ascending: true });

  // Bucket is private -- sign before anything renders or embeds these.
  const submissions = await withResolvedPhotos((subs || []) as ReportSubmission[]);
  const totalSqFt = submissions.reduce((sum, s) => sum + Number(s.sq_feet || 0), 0);

  const region = alloc?.regions as unknown as {
  name?: string | null;
  projects?: { name?: string | null } | null;
};

  return {
    projectName: region?.projects?.name || 'Unknown Project',
    regionName: region?.name || 'Unknown Region',
    field_workerName: profile?.full_name || 'Unknown FieldWorker',
    weekStart,
    weekEnd,
    submissions,
    totalSqFt,
  };
}

// Convert image URL to base64 data URL for embedding in PDF/PPTX
export async function imageUrlToBase64(url: string, retries = 2): Promise<string | null> {
  let lastError = null;
  for (let i = 0; i <= retries; i++) {
    try {
      // Add a cache-buster query param so the browser bypasses potentially cached non-CORS responses
      const fetchUrl = url + (url.includes('?') ? '&' : '?') + `cb=${Date.now()}`;
      const response = await fetch(fetchUrl, { mode: 'cors' });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      
      const blob = await response.blob();
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      lastError = err;
      if (i < retries) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS)); // wait 500ms before retry
      }
    }
  }
  
  logger.error('report.image_fetch_failed', { format: 'report', retries, error: lastError });
  return null;
}
