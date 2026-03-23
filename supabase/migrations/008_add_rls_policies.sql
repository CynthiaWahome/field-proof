-- Migration: Add RLS policies for anon/authenticated users
-- Fixes: permission denied for table field_worker_projects

-- Allow authenticated users to access their own projects
CREATE POLICY "Allow authenticated users to read own projects" ON public.field_worker_projects
  FOR SELECT TO authenticated
  USING (auth.uid() = field_worker_id);

CREATE POLICY "Allow authenticated users to insert own projects" ON public.field_worker_projects
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = field_worker_id);

CREATE POLICY "Allow authenticated users to update own projects" ON public.field_worker_projects
  FOR UPDATE TO authenticated
  USING (auth.uid() = field_worker_id);

CREATE POLICY "Allow authenticated users to delete own projects" ON public.field_worker_projects
  FOR DELETE TO authenticated
  USING (auth.uid() = field_worker_id);

-- Allow anon users (public) to at least read - they need auth anyway
CREATE POLICY "Allow anon to read projects" ON public.field_worker_projects
  FOR SELECT TO anon
  USING (auth.uid() = field_worker_id);
