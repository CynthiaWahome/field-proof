CREATE TABLE IF NOT EXISTS public.submissions (
  id                      UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  field_worker_id         UUID        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  field_worker_project_id UUID        REFERENCES public.field_worker_projects(id) ON DELETE CASCADE,
  allocation_id           UUID        REFERENCES public.allocations(id) ON DELETE SET NULL,
  shop_name               TEXT,
  shop_phone              TEXT,
  length_ft               NUMERIC,
  height_ft               NUMERIC,
  sq_feet                 NUMERIC,
  before_photo_url        TEXT,
  after_photo_url         TEXT,
  before_photo_hash       TEXT,
  after_photo_hash        TEXT,
  latitude                NUMERIC,
  longitude               NUMERIC,
  location_name           TEXT,
  captured_at             TIMESTAMPTZ,
  submitted_at            TIMESTAMPTZ DEFAULT now(),
  entry_number            INTEGER     DEFAULT 1,
  status                  TEXT        NOT NULL DEFAULT 'pending',
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.weekly_reports (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id         UUID        REFERENCES public.allocations(id) ON DELETE CASCADE,
  week_start            DATE        NOT NULL,
  week_end              DATE,
  total_submissions     INT         DEFAULT 0,
  total_sq_feet         NUMERIC     DEFAULT 0,
  approved              INT         DEFAULT 0,
  rejected              INT         DEFAULT 0,
  supervisor_signed_url TEXT,
  manager_signed_url    TEXT,
  status                TEXT        DEFAULT 'draft',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(allocation_id, week_start)
);


ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_reports ENABLE ROW LEVEL SECURITY;

-- Safety Trigger: Processed submissions cannot be modified
CREATE OR REPLACE FUNCTION public.guard_submission_status()
RETURNS TRIGGER AS $$
BEGIN
  IF (OLD.status = 'approved' OR OLD.status = 'rejected') AND (NEW.status = OLD.status) THEN
    RAISE EXCEPTION 'Processed submissions cannot be modified.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_submission_status ON public.submissions;
CREATE TRIGGER trg_guard_submission_status
  BEFORE UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.guard_submission_status();

-- submissions Policies
CREATE POLICY "submissions_worker_access" ON public.submissions
  FOR ALL TO authenticated USING (field_worker_id = auth.uid());
CREATE POLICY "submissions_reviewer_select" ON public.submissions
  FOR SELECT TO authenticated 
  USING (public.has_role(auth.uid(), 'supervisor') OR public.has_role(auth.uid(), 'manager') OR public.has_role(auth.uid(), 'admin'));

-- weekly_reports Policies
CREATE POLICY "weekly_reports_worker_select" ON public.weekly_reports 
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.allocations 
      WHERE allocations.id = weekly_reports.allocation_id 
      AND allocations.field_worker_id = auth.uid()
    )
  );

CREATE POLICY "weekly_reports_reviewer_access" ON public.weekly_reports 
  FOR SELECT TO authenticated 
  USING (public.has_role(auth.uid(), 'supervisor') OR public.has_role(auth.uid(), 'manager') OR public.has_role(auth.uid(), 'admin'));

-- Permissions
GRANT ALL ON public.submissions TO service_role, authenticated;
GRANT ALL ON public.weekly_reports TO service_role, authenticated;


-- Storage
INSERT INTO storage.buckets (id, name, public) 
VALUES ('photos', 'photos', true)
ON CONFLICT (id) DO NOTHING;

-- STORAGE RLS
-- NOTE: `ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY` was removed here.
-- storage.objects is owned by supabase_storage_admin, not the migration role, so the
-- statement fails with "must be owner of table objects (SQLSTATE 42501)". RLS is
-- already enabled on that table by Supabase itself, so the statement was a no-op
-- even where it did succeed.
DROP POLICY IF EXISTS "Public Access" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload photos" ON storage.objects;
CREATE POLICY "Public Access" ON storage.objects FOR SELECT USING (bucket_id = 'photos');
CREATE POLICY "Authenticated users can upload photos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'photos');
