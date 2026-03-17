-- Fix field_worker submission flow access: convert key RLS policies to PERMISSIVE
-- Allocations
DROP POLICY IF EXISTS "FieldWorkers see own allocations" ON public.allocations;
DROP POLICY IF EXISTS "Admins manage allocations" ON public.allocations;
DROP POLICY IF EXISTS "Supervisor view allocations" ON public.allocations;
DROP POLICY IF EXISTS "Manager view allocations" ON public.allocations;

CREATE POLICY "FieldWorkers see own allocations"
ON public.allocations
FOR SELECT
TO authenticated
USING (auth.uid() = painter_id);

CREATE POLICY "Admins manage allocations"
ON public.allocations
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Supervisor view allocations"
ON public.allocations
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'supervisor'::app_role));

CREATE POLICY "Manager view allocations"
ON public.allocations
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'manager'::app_role));

-- Submissions
DROP POLICY IF EXISTS "FieldWorkers see own submissions" ON public.submissions;
DROP POLICY IF EXISTS "FieldWorkers create submissions" ON public.submissions;
DROP POLICY IF EXISTS "FieldWorkers update own draft submissions" ON public.submissions;
DROP POLICY IF EXISTS "Admins manage submissions" ON public.submissions;
DROP POLICY IF EXISTS "Supervisor view submissions" ON public.submissions;
DROP POLICY IF EXISTS "Manager view submissions" ON public.submissions;

CREATE POLICY "FieldWorkers see own submissions"
ON public.submissions
FOR SELECT
TO authenticated
USING (auth.uid() = painter_id);

CREATE POLICY "FieldWorkers create submissions"
ON public.submissions
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = painter_id);

CREATE POLICY "FieldWorkers update own draft submissions"
ON public.submissions
FOR UPDATE
TO authenticated
USING ((auth.uid() = painter_id) AND (status = 'draft'::text));

CREATE POLICY "Admins manage submissions"
ON public.submissions
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Supervisor view submissions"
ON public.submissions
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'supervisor'::app_role));

CREATE POLICY "Manager view submissions"
ON public.submissions
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'manager'::app_role));