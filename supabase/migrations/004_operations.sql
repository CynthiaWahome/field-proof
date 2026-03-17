
-- 1. ALLOCATIONS
CREATE TABLE public.allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  field_worker_id UUID REFERENCES auth.users(id) NOT NULL,
  supervisor_id UUID REFERENCES auth.users(id),
  manager_id UUID REFERENCES auth.users(id),
  status TEXT NOT NULL DEFAULT 'pending',
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.allocations ENABLE ROW LEVEL SECURITY;

-- 2. SUBMISSIONS
CREATE TABLE public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id UUID REFERENCES public.allocations(id) ON DELETE CASCADE NOT NULL,
  field_worker_id UUID REFERENCES auth.users(id) NOT NULL,
  photo_url TEXT NOT NULL,
  before_photo_url TEXT,
  after_photo_url TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  entry_number INTEGER DEFAULT 1,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

-- 3. WEEKLY REPORTS
CREATE TABLE public.weekly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id UUID REFERENCES public.allocations(id) ON DELETE CASCADE NOT NULL,
  week_start DATE NOT NULL,
  week_end DATE,
  total_submissions INT DEFAULT 0,
  approved INT DEFAULT 0,
  rejected INT DEFAULT 0,
  supervisor_signed_url TEXT,
  manager_signed_url TEXT,
  status TEXT DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.weekly_reports ENABLE ROW LEVEL SECURITY;

-- 4. SECURITY LOCK
CREATE OR REPLACE FUNCTION public.guard_submission_status()
RETURNS TRIGGER AS $$
BEGIN
  IF (OLD.status = 'approved' OR OLD.status = 'rejected') AND (NEW.status = OLD.status) THEN
    RAISE EXCEPTION 'Processed submissions cannot be modified.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_guard_submission_status
  BEFORE UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.guard_submission_status();

-- 5. POLICIES
CREATE POLICY "Workers see own allocations" ON public.allocations FOR SELECT USING (auth.uid() = field_worker_id);
CREATE POLICY "Workers manage own submissions" ON public.submissions FOR ALL USING (auth.uid() = field_worker_id);
CREATE POLICY "Reviewer read access" ON public.submissions FOR SELECT USING (public.has_role(auth.uid(), 'supervisor') OR public.has_role(auth.uid(), 'manager'));
CREATE POLICY "Reports read access" ON public.weekly_reports FOR SELECT TO authenticated USING (true);
