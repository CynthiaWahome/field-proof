
-- 1) Make allocation_id nullable for free painters
ALTER TABLE public.submissions ALTER COLUMN allocation_id DROP NOT NULL;

-- 2) Add location_name for free-text location input
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS location_name text;

-- 3) Add length_ft and height_ft columns so we can store dimensions
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS length_ft numeric;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS height_ft numeric;

-- 4) Fix ALL RLS policies to be PERMISSIVE (they're currently all RESTRICTIVE which blocks access)
-- user_roles
DROP POLICY IF EXISTS "Users can read own roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;
CREATE POLICY "Users can read own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage roles" ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

-- profiles
DROP POLICY IF EXISTS "Profiles viewable by authenticated" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Profiles viewable by authenticated" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- projects
DROP POLICY IF EXISTS "Projects viewable by authenticated" ON public.projects;
DROP POLICY IF EXISTS "Admins manage projects" ON public.projects;
CREATE POLICY "Projects viewable by authenticated" ON public.projects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage projects" ON public.projects FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

-- regions
DROP POLICY IF EXISTS "Regions viewable by authenticated" ON public.regions;
DROP POLICY IF EXISTS "Admins manage regions" ON public.regions;
CREATE POLICY "Regions viewable by authenticated" ON public.regions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage regions" ON public.regions FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

-- allocations
DROP POLICY IF EXISTS "Painters see own allocations" ON public.allocations;
DROP POLICY IF EXISTS "Admins manage allocations" ON public.allocations;
DROP POLICY IF EXISTS "SE view allocations" ON public.allocations;
DROP POLICY IF EXISTS "ZSM view allocations" ON public.allocations;
CREATE POLICY "Painters see own allocations" ON public.allocations FOR SELECT TO authenticated USING (auth.uid() = painter_id);
CREATE POLICY "Admins manage allocations" ON public.allocations FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "SE view allocations" ON public.allocations FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'se'::app_role));
CREATE POLICY "ZSM view allocations" ON public.allocations FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'zsm'::app_role));

-- submissions
DROP POLICY IF EXISTS "Painters see own submissions" ON public.submissions;
DROP POLICY IF EXISTS "Painters create submissions" ON public.submissions;
DROP POLICY IF EXISTS "Painters update own draft submissions" ON public.submissions;
DROP POLICY IF EXISTS "Admins manage submissions" ON public.submissions;
DROP POLICY IF EXISTS "SE view submissions" ON public.submissions;
DROP POLICY IF EXISTS "ZSM view submissions" ON public.submissions;
CREATE POLICY "Painters see own submissions" ON public.submissions FOR SELECT TO authenticated USING (auth.uid() = painter_id);
CREATE POLICY "Painters create submissions" ON public.submissions FOR INSERT TO authenticated WITH CHECK (auth.uid() = painter_id);
CREATE POLICY "Painters update own draft submissions" ON public.submissions FOR UPDATE TO authenticated USING (auth.uid() = painter_id);
CREATE POLICY "Admins manage submissions" ON public.submissions FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "SE view submissions" ON public.submissions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'se'::app_role));
CREATE POLICY "ZSM view submissions" ON public.submissions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'zsm'::app_role));

-- weekly_reports
DROP POLICY IF EXISTS "Admins manage reports" ON public.weekly_reports;
DROP POLICY IF EXISTS "SE view and update reports" ON public.weekly_reports;
DROP POLICY IF EXISTS "SE update reports" ON public.weekly_reports;
DROP POLICY IF EXISTS "ZSM view and update reports" ON public.weekly_reports;
DROP POLICY IF EXISTS "ZSM update reports" ON public.weekly_reports;
DROP POLICY IF EXISTS "Painters view own reports" ON public.weekly_reports;
CREATE POLICY "Admins manage reports" ON public.weekly_reports FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "SE view reports" ON public.weekly_reports FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'se'::app_role));
CREATE POLICY "SE update reports" ON public.weekly_reports FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'se'::app_role));
CREATE POLICY "ZSM view reports" ON public.weekly_reports FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'zsm'::app_role));
CREATE POLICY "ZSM update reports" ON public.weekly_reports FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'zsm'::app_role));
CREATE POLICY "Painters view own reports" ON public.weekly_reports FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM allocations a WHERE a.id = weekly_reports.allocation_id AND a.painter_id = auth.uid()));

-- report_flags
DROP POLICY IF EXISTS "Admins manage flags" ON public.report_flags;
DROP POLICY IF EXISTS "SE manage flags" ON public.report_flags;
DROP POLICY IF EXISTS "ZSM view flags" ON public.report_flags;
DROP POLICY IF EXISTS "Painters see own flags" ON public.report_flags;
CREATE POLICY "Admins manage flags" ON public.report_flags FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "SE manage flags" ON public.report_flags FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'se'::app_role));
CREATE POLICY "ZSM view flags" ON public.report_flags FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'zsm'::app_role));
CREATE POLICY "Painters see own flags" ON public.report_flags FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM submissions s WHERE s.id = report_flags.submission_id AND s.painter_id = auth.uid()));

-- audit_log
DROP POLICY IF EXISTS "Admin view audit log" ON public.audit_log;
DROP POLICY IF EXISTS "Auditors view audit log" ON public.audit_log;
CREATE POLICY "Admin view audit log" ON public.audit_log FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Auditors view audit log" ON public.audit_log FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'auditor'::app_role));

-- 5) Auto-assign painter role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, full_name, phone)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email), NEW.raw_user_meta_data->>'phone');
  
  -- Auto-assign painter role for self-signup users
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'painter')
  ON CONFLICT (user_id, role) DO NOTHING;
  
  RETURN NEW;
END;
$$;

-- Recreate the trigger
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
