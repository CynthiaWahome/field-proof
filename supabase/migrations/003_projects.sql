
-- 1. PROJECTS TABLE
CREATE TABLE public.projects (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  client_name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'Kenya',
  county TEXT,
  sub_county TEXT,
  ward TEXT,
  site_name TEXT,
  claim_code TEXT UNIQUE,
  company_id UUID REFERENCES public.companies(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- 2. POLICIES
CREATE POLICY "Projects read access" ON public.projects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage projects" ON public.projects FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Workers create personal projects" ON public.projects FOR INSERT TO authenticated 
  WITH CHECK (company_id IS NULL AND public.has_role(auth.uid(), 'field_worker'));
