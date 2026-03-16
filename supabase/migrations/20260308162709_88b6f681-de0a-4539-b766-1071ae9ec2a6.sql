
-- Allow painters to delete their own draft/queued submissions
CREATE POLICY "Painters delete own draft submissions"
ON public.submissions
FOR DELETE
TO authenticated
USING (auth.uid() = painter_id AND status IN ('draft', 'queued'));
