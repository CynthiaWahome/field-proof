-- Migration: Fix INSERT permissions specifically
-- Fixes: 403 Forbidden on POST

-- Grant table permissions directly
GRANT ALL ON public.field_worker_projects TO authenticated, anon, service_role;

-- Drop and recreate policies that specifically allow INSERT
DROP POLICY IF EXISTS "allow_all_authenticated" ON public.field_worker_projects;
DROP POLICY IF EXISTS "allow_anon_read" ON public.field_worker_projects;

-- Create permissive policies for all operations
CREATE POLICY "authenticated_full_access" ON public.field_worker_projects
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "anon_read_only" ON public.field_worker_projects
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "service_role_full_access" ON public.field_worker_projects
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
