import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, MapPin, Flag } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import ListPagination from '@/components/ListPagination';

import { PAGE_SIZE } from '@/lib/constants';
import { withResolvedPhotos } from '@/lib/photo-urls';
import { FRAUD_TYPES } from '@/lib/constants';
// ...
// const PAGE_SIZE = 20; // Removed

const SubmissionsPage = () => {
  const { user } = useAuth();
  const [submissions, setSubmissions] = useState<Tables<'submissions'>[]>([]);
  const [page, setPage] = useState(0);
  const [count, setCount] = useState(0);

  const fetchSubmissions = useCallback(async (p: number) => {
    const from = p * PAGE_SIZE;
    const { data, count: total } = await supabase
      .from('submissions')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    setSubmissions(await withResolvedPhotos(data || []));
    setCount(total || 0);
  }, []);

  useEffect(() => { fetchSubmissions(page); }, [page, fetchSubmissions]);

  const handleFlag = async (submissionId: string) => {
    if (!user) return;

    // Flagging is two writes, and the first one may already have happened. When
    // the status update below fails, the flag row survives and the button comes
    // back -- so a retry would insert a second flag for the same submission.
    // Checking first makes the retry path repeatable instead of duplicating.
    const { data: alreadyFlagged, error: lookupError } = await supabase
      .from('report_flags')
      .select('id')
      .eq('submission_id', submissionId)
      .eq('flagged_by', user.id)
      .limit(1);

    if (lookupError) { toast.error(lookupError.message); return; }

    if (!alreadyFlagged?.length) {
      const { error } = await supabase.from('report_flags').insert({
        submission_id: submissionId,
        flagged_by: user.id,
        // The constant, not a literal. FraudAlertsPanel groups flags by exact
        // match against these four values and drops groups with no items, so a
        // fraud_type outside the vocabulary renders nowhere at all.
        fraud_type: FRAUD_TYPES.MANUAL,
        reason: 'Flagged for review',
      });
      if (error) { toast.error(error.message); return; }
    }

    // The second write, which was never checked. If the flag row lands but this
    // fails or matches no row, the review record exists while the submission
    // still looks unflagged -- and the screen used to announce success
    // regardless. `.select('id')` is what makes "no rows matched"
    // distinguishable from "updated", since an update affecting nothing is not
    // an error.
    const { data: updated, error: statusError } = await supabase
      .from('submissions')
      .update({ status: 'flagged' })
      .eq('id', submissionId)
      .select('id');

    if (statusError || !updated?.length) {
      toast.error(
        statusError?.message ??
          'Flag saved, but the submission could not be marked as flagged. Please try again.',
      );
      fetchSubmissions(page);
      return;
    }

    toast.success('Submission flagged');
    fetchSubmissions(page);
  };

  const totalPages = Math.ceil(count / PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">All Submissions</h1>
        <span className="text-sm text-muted-foreground">{count} total</span>
      </div>
      {submissions.length === 0 ? (
        <div className="bg-card rounded-xl border p-8 text-center text-muted-foreground">
          <p>No submissions yet</p>
        </div>
      ) : (
        <>
          {submissions.map((s) => (
            <Card key={s.id} className={s.status === 'flagged' ? 'border-destructive' : ''}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold">#{s.entry_number} — {s.shop_name}</p>
                    <p className="text-sm text-muted-foreground">{Math.round(Number(s.sq_feet))} sq ft</p>
                    <p className="text-xs text-muted-foreground">{new Date(s.created_at).toLocaleDateString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {s.status === 'flagged' ? (
                      <Badge variant="destructive"><AlertTriangle className="w-3 h-3 mr-1" />Flagged</Badge>
                    ) : (
                      <Button variant="ghost" size="sm" onClick={() => handleFlag(s.id)}>
                        <Flag className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
                {s.latitude != null && s.longitude != null && (
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-2">
                    <MapPin className="w-3 h-3" /> {s.latitude.toFixed(4)}, {s.longitude.toFixed(4)}
                  </div>
                )}
                {(s.before_photo_url || s.after_photo_url) && (
                  <div className="grid grid-cols-2 gap-2 mt-3">
                    {s.before_photo_url && <img src={s.before_photo_url} alt={`Before photo of ${s.shop_name}`} className="rounded-lg aspect-square object-cover" />}
                    {s.after_photo_url && <img src={s.after_photo_url} alt={`After photo of ${s.shop_name}`} className="rounded-lg aspect-square object-cover" />}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
          <ListPagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
};

export default SubmissionsPage;
