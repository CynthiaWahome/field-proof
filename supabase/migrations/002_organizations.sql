
-- 1. COMPANIES
CREATE TABLE public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- 2. ADD LINK TO PROFILES
ALTER TABLE public.profiles ADD COLUMN company_id UUID REFERENCES public.companies(id);

-- 3. POLICIES
CREATE POLICY "Companies read access" ON public.companies FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage companies" ON public.companies FOR ALL USING (public.has_role(auth.uid(), 'admin'));
