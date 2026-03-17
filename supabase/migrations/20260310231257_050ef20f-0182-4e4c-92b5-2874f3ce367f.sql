
-- ============================================================
-- 1. RECREATE ALL MISSING TRIGGERS
-- ============================================================

-- handle_new_user trigger on auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Profile validation
DROP TRIGGER IF EXISTS trg_validate_profile ON public.profiles;
CREATE TRIGGER trg_validate_profile
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.validate_profile_fields();

-- Profile updated_at
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Submission validation
DROP TRIGGER IF EXISTS trg_validate_submission ON public.submissions;
CREATE TRIGGER trg_validate_submission
  BEFORE INSERT OR UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.validate_submission_fields();

-- Submission entry number
DROP TRIGGER IF EXISTS trg_assign_entry_number ON public.submissions;
CREATE TRIGGER trg_assign_entry_number
  BEFORE INSERT ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.assign_submission_entry_number();

-- Submission status guard
DROP TRIGGER IF EXISTS trg_guard_submission_status ON public.submissions;
CREATE TRIGGER trg_guard_submission_status
  BEFORE UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.guard_submission_status();

-- FieldWorker project validation
DROP TRIGGER IF EXISTS trg_validate_painter_project ON public.painter_projects;
CREATE TRIGGER trg_validate_painter_project
  BEFORE INSERT OR UPDATE ON public.painter_projects
  FOR EACH ROW EXECUTE FUNCTION public.validate_painter_project_fields();

-- Enforce max 3 field_worker projects
DROP TRIGGER IF EXISTS trg_enforce_max_projects ON public.painter_projects;
CREATE TRIGGER trg_enforce_max_projects
  BEFORE INSERT ON public.painter_projects
  FOR EACH ROW EXECUTE FUNCTION public.enforce_max_painter_projects();

-- Enforce single active project
DROP TRIGGER IF EXISTS trg_enforce_single_active ON public.painter_projects;
CREATE TRIGGER trg_enforce_single_active
  BEFORE INSERT OR UPDATE ON public.painter_projects
  FOR EACH ROW EXECUTE FUNCTION public.enforce_single_active_project();

-- Budget entry validation
DROP TRIGGER IF EXISTS trg_validate_budget_entry ON public.budget_entries;
CREATE TRIGGER trg_validate_budget_entry
  BEFORE INSERT OR UPDATE ON public.budget_entries
  FOR EACH ROW EXECUTE FUNCTION public.validate_budget_entry();

-- ============================================================
-- 2. MISSING INDEXES (idempotent)
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_allocations_painter_id ON public.allocations(painter_id);
CREATE INDEX IF NOT EXISTS idx_allocations_se_id ON public.allocations(se_id);
CREATE INDEX IF NOT EXISTS idx_allocations_zsm_id ON public.allocations(zsm_id);
CREATE INDEX IF NOT EXISTS idx_allocations_region_id ON public.allocations(region_id);
CREATE INDEX IF NOT EXISTS idx_submissions_painter_id ON public.submissions(painter_id);
CREATE INDEX IF NOT EXISTS idx_submissions_allocation_id ON public.submissions(allocation_id);
CREATE INDEX IF NOT EXISTS idx_submissions_painter_project_id ON public.submissions(painter_project_id);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON public.submissions(status);
CREATE INDEX IF NOT EXISTS idx_painter_projects_painter_id ON public.painter_projects(painter_id);
CREATE INDEX IF NOT EXISTS idx_budget_entries_painter_id ON public.budget_entries(painter_id);
CREATE INDEX IF NOT EXISTS idx_budget_entries_painter_project_id ON public.budget_entries(painter_project_id);
CREATE INDEX IF NOT EXISTS idx_report_flags_submission_id ON public.report_flags(submission_id);
CREATE INDEX IF NOT EXISTS idx_weekly_reports_allocation_id ON public.weekly_reports(allocation_id);
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_regions_project_id ON public.regions(project_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON public.audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_table_record ON public.audit_log(table_name, record_id);

-- ============================================================
-- 3. STORAGE: scope uploads to user's own folder
-- ============================================================

DROP POLICY IF EXISTS "Users upload to own folder" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload photos" ON storage.objects;
DROP POLICY IF EXISTS "auth-uploads" ON storage.objects;

CREATE POLICY "Users upload to own folder"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'photos'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Ensure authenticated can read photos
DROP POLICY IF EXISTS "Photos publicly readable" ON storage.objects;
DROP POLICY IF EXISTS "public-read" ON storage.objects;
CREATE POLICY "Photos publicly readable"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'photos');
