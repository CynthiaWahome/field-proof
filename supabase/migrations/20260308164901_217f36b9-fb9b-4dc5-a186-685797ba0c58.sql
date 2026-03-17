
-- Drop all RESTRICTIVE policies and recreate as PERMISSIVE

-- ============ painter_projects ============
DROP POLICY IF EXISTS "FieldWorkers manage own projects" ON public.painter_projects;
DROP POLICY IF EXISTS "Admins view all field_worker projects" ON public.painter_projects;

CREATE POLICY "FieldWorkers manage own projects" ON public.painter_projects
  FOR ALL TO authenticated
  USING (auth.uid() = painter_id)
  WITH CHECK (auth.uid() = painter_id);

CREATE POLICY "Admins view all field_worker projects" ON public.painter_projects
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

-- ============ submissions ============
DROP POLICY IF EXISTS "FieldWorkers see own submissions" ON public.submissions;
DROP POLICY IF EXISTS "FieldWorkers create submissions" ON public.submissions;
DROP POLICY IF EXISTS "FieldWorkers update own draft submissions" ON public.submissions;
DROP POLICY IF EXISTS "FieldWorkers delete own draft submissions" ON public.submissions;
DROP POLICY IF EXISTS "Admins manage submissions" ON public.submissions;
DROP POLICY IF EXISTS "Supervisor view submissions" ON public.submissions;
DROP POLICY IF EXISTS "Manager view submissions" ON public.submissions;

CREATE POLICY "FieldWorkers see own submissions" ON public.submissions
  FOR SELECT TO authenticated
  USING (auth.uid() = painter_id);

CREATE POLICY "FieldWorkers create submissions" ON public.submissions
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = painter_id);

CREATE POLICY "FieldWorkers update own draft submissions" ON public.submissions
  FOR UPDATE TO authenticated
  USING (auth.uid() = painter_id);

CREATE POLICY "FieldWorkers delete own draft submissions" ON public.submissions
  FOR DELETE TO authenticated
  USING (auth.uid() = painter_id AND status IN ('draft', 'queued'));

CREATE POLICY "Admins manage submissions" ON public.submissions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Supervisor view submissions" ON public.submissions
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'supervisor'::app_role));

CREATE POLICY "Manager view submissions" ON public.submissions
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'manager'::app_role));

-- ============ profiles ============
DROP POLICY IF EXISTS "Profiles viewable by authenticated" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

CREATE POLICY "Profiles viewable by authenticated" ON public.profiles
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- ============ user_roles ============
DROP POLICY IF EXISTS "Users can read own roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;

CREATE POLICY "Users can read own roles" ON public.user_roles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage roles" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

-- ============ allocations ============
DROP POLICY IF EXISTS "FieldWorkers see own allocations" ON public.allocations;
DROP POLICY IF EXISTS "Admins manage allocations" ON public.allocations;
DROP POLICY IF EXISTS "Supervisor view allocations" ON public.allocations;
DROP POLICY IF EXISTS "Manager view allocations" ON public.allocations;

CREATE POLICY "FieldWorkers see own allocations" ON public.allocations
  FOR SELECT TO authenticated
  USING (auth.uid() = painter_id);

CREATE POLICY "Admins manage allocations" ON public.allocations
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Supervisor view allocations" ON public.allocations
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'supervisor'::app_role));

CREATE POLICY "Manager view allocations" ON public.allocations
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'manager'::app_role));

-- ============ projects ============
DROP POLICY IF EXISTS "Projects viewable by authenticated" ON public.projects;
DROP POLICY IF EXISTS "Admins manage projects" ON public.projects;

CREATE POLICY "Projects viewable by authenticated" ON public.projects
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Admins manage projects" ON public.projects
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

-- ============ regions ============
DROP POLICY IF EXISTS "Regions viewable by authenticated" ON public.regions;
DROP POLICY IF EXISTS "Admins manage regions" ON public.regions;

CREATE POLICY "Regions viewable by authenticated" ON public.regions
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Admins manage regions" ON public.regions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

-- ============ report_flags ============
DROP POLICY IF EXISTS "Admins manage flags" ON public.report_flags;
DROP POLICY IF EXISTS "Supervisor manage flags" ON public.report_flags;
DROP POLICY IF EXISTS "Manager view flags" ON public.report_flags;
DROP POLICY IF EXISTS "FieldWorkers see own flags" ON public.report_flags;

CREATE POLICY "Admins manage flags" ON public.report_flags
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Supervisor manage flags" ON public.report_flags
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'supervisor'::app_role));

CREATE POLICY "Manager view flags" ON public.report_flags
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'manager'::app_role));

CREATE POLICY "FieldWorkers see own flags" ON public.report_flags
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM submissions s
    WHERE s.id = report_flags.submission_id AND s.painter_id = auth.uid()
  ));

-- ============ weekly_reports ============
DROP POLICY IF EXISTS "Admins manage reports" ON public.weekly_reports;
DROP POLICY IF EXISTS "Supervisor view reports" ON public.weekly_reports;
DROP POLICY IF EXISTS "Supervisor update reports" ON public.weekly_reports;
DROP POLICY IF EXISTS "Manager view reports" ON public.weekly_reports;
DROP POLICY IF EXISTS "Manager update reports" ON public.weekly_reports;
DROP POLICY IF EXISTS "FieldWorkers view own reports" ON public.weekly_reports;

CREATE POLICY "Admins manage reports" ON public.weekly_reports
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Supervisor view reports" ON public.weekly_reports
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'supervisor'::app_role));

CREATE POLICY "Supervisor update reports" ON public.weekly_reports
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'supervisor'::app_role));

CREATE POLICY "Manager view reports" ON public.weekly_reports
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'manager'::app_role));

CREATE POLICY "Manager update reports" ON public.weekly_reports
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'manager'::app_role));

CREATE POLICY "FieldWorkers view own reports" ON public.weekly_reports
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM allocations a
    WHERE a.id = weekly_reports.allocation_id AND a.painter_id = auth.uid()
  ));

-- ============ audit_log ============
DROP POLICY IF EXISTS "Admin view audit log" ON public.audit_log;
DROP POLICY IF EXISTS "Auditors view audit log" ON public.audit_log;

CREATE POLICY "Admin view audit log" ON public.audit_log
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Auditors view audit log" ON public.audit_log
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'auditor'::app_role));
