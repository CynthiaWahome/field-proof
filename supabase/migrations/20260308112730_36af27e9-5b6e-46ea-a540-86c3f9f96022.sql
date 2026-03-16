
-- Drop existing tables that will be replaced
DROP TABLE IF EXISTS fraud_flags CASCADE;
DROP TABLE IF EXISTS weekly_reports CASCADE;
DROP TABLE IF EXISTS submissions CASCADE;
DROP TABLE IF EXISTS allocations CASCADE;
DROP TABLE IF EXISTS tenders CASCADE;
DROP TABLE IF EXISTS companies CASCADE;
DROP TABLE IF EXISTS regions CASCADE;

-- Create projects table
CREATE TABLE public.projects (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  client_name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Projects viewable by authenticated" ON public.projects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage projects" ON public.projects FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Recreate regions with project_id, country, county
CREATE TABLE public.regions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'Kenya',
  county TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Regions viewable by authenticated" ON public.regions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage regions" ON public.regions FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Recreate allocations with se_id, zsm_id, start/end dates
CREATE TABLE public.allocations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  painter_id UUID NOT NULL,
  region_id UUID REFERENCES public.regions(id) ON DELETE CASCADE NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  se_id UUID,
  zsm_id UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.allocations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Painters see own allocations" ON public.allocations FOR SELECT TO authenticated USING (auth.uid() = painter_id);
CREATE POLICY "Admins manage allocations" ON public.allocations FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "SE view allocations" ON public.allocations FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'se'));
CREATE POLICY "ZSM view allocations" ON public.allocations FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'zsm'));

-- Recreate submissions with shop details, before/after photos, entry_number
CREATE TABLE public.submissions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  allocation_id UUID REFERENCES public.allocations(id) ON DELETE CASCADE NOT NULL,
  painter_id UUID NOT NULL,
  shop_name TEXT NOT NULL,
  shop_phone TEXT,
  sq_feet NUMERIC NOT NULL DEFAULT 0,
  before_photo_url TEXT,
  after_photo_url TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  captured_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  submitted_at TIMESTAMP WITH TIME ZONE,
  entry_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Painters see own submissions" ON public.submissions FOR SELECT TO authenticated USING (auth.uid() = painter_id);
CREATE POLICY "Painters create submissions" ON public.submissions FOR INSERT TO authenticated WITH CHECK (auth.uid() = painter_id);
CREATE POLICY "Painters update own draft submissions" ON public.submissions FOR UPDATE TO authenticated USING (auth.uid() = painter_id AND status = 'draft');
CREATE POLICY "Admins manage submissions" ON public.submissions FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "SE view submissions" ON public.submissions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'se'));
CREATE POLICY "ZSM view submissions" ON public.submissions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'zsm'));

-- Recreate weekly_reports with allocation-based model and approval workflow
CREATE TABLE public.weekly_reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  allocation_id UUID REFERENCES public.allocations(id) ON DELETE CASCADE NOT NULL,
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,
  total_sq_feet NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  se_signed_photo_url TEXT,
  zsm_signed_photo_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.weekly_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage reports" ON public.weekly_reports FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "SE view and update reports" ON public.weekly_reports FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'se'));
CREATE POLICY "SE update reports" ON public.weekly_reports FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'se'));
CREATE POLICY "ZSM view and update reports" ON public.weekly_reports FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'zsm'));
CREATE POLICY "ZSM update reports" ON public.weekly_reports FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'zsm'));
CREATE POLICY "Painters view own reports" ON public.weekly_reports FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.allocations a WHERE a.id = allocation_id AND a.painter_id = auth.uid())
);

-- Create report_flags table
CREATE TABLE public.report_flags (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  submission_id UUID REFERENCES public.submissions(id) ON DELETE CASCADE NOT NULL,
  flagged_by UUID NOT NULL,
  reason TEXT NOT NULL,
  resolved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.report_flags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage flags" ON public.report_flags FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "SE manage flags" ON public.report_flags FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'se'));
CREATE POLICY "ZSM view flags" ON public.report_flags FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'zsm'));
CREATE POLICY "Painters see own flags" ON public.report_flags FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.submissions s WHERE s.id = submission_id AND s.painter_id = auth.uid())
);

-- Create storage bucket for photos
INSERT INTO storage.buckets (id, name, public) VALUES ('photos', 'photos', true);

-- Storage RLS policies
CREATE POLICY "Authenticated users can upload photos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'photos');
CREATE POLICY "Anyone can view photos" ON storage.objects FOR SELECT USING (bucket_id = 'photos');
CREATE POLICY "Users can update own photos" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::text);
