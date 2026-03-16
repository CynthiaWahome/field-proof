-- Fix painter submission flow access: convert key RLS policies to PERMISSIVE
-- Allocations
DROP POLICY IF EXISTS "Painters see own allocations" ON public.allocations;
DROP POLICY IF EXISTS "Admins manage allocations" ON public.allocations;
DROP POLICY IF EXISTS "SE view allocations" ON public.allocations;
DROP POLICY IF EXISTS "ZSM view allocations" ON public.allocations;

CREATE POLICY "Painters see own allocations"
ON public.allocations
FOR SELECT
TO authenticated
USING (auth.uid() = painter_id);

CREATE POLICY "Admins manage allocations"
ON public.allocations
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "SE view allocations"
ON public.allocations
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'se'::app_role));

CREATE POLICY "ZSM view allocations"
ON public.allocations
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'zsm'::app_role));

-- Submissions
DROP POLICY IF EXISTS "Painters see own submissions" ON public.submissions;
DROP POLICY IF EXISTS "Painters create submissions" ON public.submissions;
DROP POLICY IF EXISTS "Painters update own draft submissions" ON public.submissions;
DROP POLICY IF EXISTS "Admins manage submissions" ON public.submissions;
DROP POLICY IF EXISTS "SE view submissions" ON public.submissions;
DROP POLICY IF EXISTS "ZSM view submissions" ON public.submissions;

CREATE POLICY "Painters see own submissions"
ON public.submissions
FOR SELECT
TO authenticated
USING (auth.uid() = painter_id);

CREATE POLICY "Painters create submissions"
ON public.submissions
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = painter_id);

CREATE POLICY "Painters update own draft submissions"
ON public.submissions
FOR UPDATE
TO authenticated
USING ((auth.uid() = painter_id) AND (status = 'draft'::text));

CREATE POLICY "Admins manage submissions"
ON public.submissions
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "SE view submissions"
ON public.submissions
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'se'::app_role));

CREATE POLICY "ZSM view submissions"
ON public.submissions
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'zsm'::app_role));