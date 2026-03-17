
-- Role enum
CREATE TYPE public.app_role AS ENUM ('field_worker', 'admin', 'supervisor', 'manager', 'auditor');

-- User roles table (security best practice)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer function for role checks
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

-- Companies
CREATE TABLE public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- Profiles (user details)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT,
  company_id UUID REFERENCES public.companies(id),
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Regions
CREATE TABLE public.regions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  parent_id UUID REFERENCES public.regions(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;

-- Tenders
CREATE TABLE public.tenders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  region_id UUID REFERENCES public.regions(id),
  status TEXT NOT NULL DEFAULT 'active',
  start_date DATE,
  end_date DATE,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.tenders ENABLE ROW LEVEL SECURITY;

-- Allocations (field_worker assigned to tender/region)
CREATE TABLE public.allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id UUID REFERENCES public.tenders(id) NOT NULL,
  painter_id UUID REFERENCES auth.users(id) NOT NULL,
  region_id UUID REFERENCES public.regions(id),
  assigned_by UUID REFERENCES auth.users(id),
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.allocations ENABLE ROW LEVEL SECURITY;

-- Submissions (field_worker photo proof submissions)
CREATE TABLE public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id UUID REFERENCES public.allocations(id) NOT NULL,
  painter_id UUID REFERENCES auth.users(id) NOT NULL,
  photo_url TEXT NOT NULL,
  location_lat DOUBLE PRECISION,
  location_lng DOUBLE PRECISION,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

-- Weekly Reports
CREATE TABLE public.weekly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id UUID REFERENCES public.tenders(id) NOT NULL,
  region_id UUID REFERENCES public.regions(id),
  week_start DATE NOT NULL,
  total_submissions INT DEFAULT 0,
  approved INT DEFAULT 0,
  rejected INT DEFAULT 0,
  generated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.weekly_reports ENABLE ROW LEVEL SECURITY;

-- Fraud Flags
CREATE TABLE public.fraud_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID REFERENCES public.submissions(id) NOT NULL,
  flag_type TEXT NOT NULL,
  description TEXT,
  flagged_by UUID REFERENCES auth.users(id),
  resolved BOOLEAN DEFAULT false,
  resolved_by UUID REFERENCES auth.users(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fraud_flags ENABLE ROW LEVEL SECURITY;

-- Audit Log
CREATE TABLE public.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  action TEXT NOT NULL,
  table_name TEXT,
  record_id UUID,
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Apply updated_at triggers
CREATE TRIGGER update_companies_updated_at BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_tenders_updated_at BEFORE UPDATE ON public.tenders FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_allocations_updated_at BEFORE UPDATE ON public.allocations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- RLS Policies

-- user_roles: users can read their own roles, admins can manage
CREATE POLICY "Users can read own roles" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage roles" ON public.user_roles FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- profiles: viewable by authenticated, editable by own user
CREATE POLICY "Profiles viewable by authenticated" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);

-- companies: viewable by authenticated
CREATE POLICY "Companies viewable by authenticated" ON public.companies FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage companies" ON public.companies FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- regions: viewable by authenticated
CREATE POLICY "Regions viewable by authenticated" ON public.regions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage regions" ON public.regions FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- tenders: viewable by authenticated
CREATE POLICY "Tenders viewable by authenticated" ON public.tenders FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage tenders" ON public.tenders FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- allocations: field_workers see their own, admins/supervisor/manager see all
CREATE POLICY "FieldWorkers see own allocations" ON public.allocations FOR SELECT USING (auth.uid() = painter_id);
CREATE POLICY "Admins manage allocations" ON public.allocations FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Supervisor view allocations" ON public.allocations FOR SELECT USING (public.has_role(auth.uid(), 'supervisor'));
CREATE POLICY "Manager view allocations" ON public.allocations FOR SELECT USING (public.has_role(auth.uid(), 'manager'));

-- submissions: field_workers see/create own, reviewers see all
CREATE POLICY "FieldWorkers see own submissions" ON public.submissions FOR SELECT USING (auth.uid() = painter_id);
CREATE POLICY "FieldWorkers create submissions" ON public.submissions FOR INSERT WITH CHECK (auth.uid() = painter_id);
CREATE POLICY "Admins manage submissions" ON public.submissions FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Supervisor view submissions" ON public.submissions FOR SELECT USING (public.has_role(auth.uid(), 'supervisor'));
CREATE POLICY "Manager view submissions" ON public.submissions FOR SELECT USING (public.has_role(auth.uid(), 'manager'));
CREATE POLICY "Auditors view submissions" ON public.submissions FOR SELECT USING (public.has_role(auth.uid(), 'auditor'));

-- weekly_reports: viewable by admin/supervisor/manager/auditor
CREATE POLICY "Admin view reports" ON public.weekly_reports FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Supervisor view reports" ON public.weekly_reports FOR SELECT USING (public.has_role(auth.uid(), 'supervisor'));
CREATE POLICY "Manager view reports" ON public.weekly_reports FOR SELECT USING (public.has_role(auth.uid(), 'manager'));
CREATE POLICY "Auditors view reports" ON public.weekly_reports FOR SELECT USING (public.has_role(auth.uid(), 'auditor'));
CREATE POLICY "Admins manage reports" ON public.weekly_reports FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- fraud_flags: viewable by admin/auditor
CREATE POLICY "Admin manage fraud flags" ON public.fraud_flags FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Auditors view fraud flags" ON public.fraud_flags FOR SELECT USING (public.has_role(auth.uid(), 'auditor'));

-- audit_log: viewable by admin/auditor
CREATE POLICY "Admin view audit log" ON public.audit_log FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Auditors view audit log" ON public.audit_log FOR SELECT USING (public.has_role(auth.uid(), 'auditor'));
