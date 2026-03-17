
-- FieldWorker-created projects for grouping submissions by location/region
CREATE TABLE public.painter_projects (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  painter_id uuid NOT NULL,
  name text NOT NULL,
  location_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true
);

ALTER TABLE public.painter_projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "FieldWorkers manage own projects" ON public.painter_projects
  FOR ALL TO authenticated USING (auth.uid() = painter_id)
  WITH CHECK (auth.uid() = painter_id);

CREATE POLICY "Admins view all field_worker projects" ON public.painter_projects
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

-- Add painter_project_id to submissions (optional grouping)
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS painter_project_id uuid REFERENCES public.painter_projects(id);
