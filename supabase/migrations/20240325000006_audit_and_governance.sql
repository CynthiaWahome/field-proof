-- 1. REGIONS
CREATE TABLE IF NOT EXISTS public.regions (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT        NOT NULL,
  description TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. REPORT FLAGS
CREATE TABLE IF NOT EXISTS public.report_flags (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id  UUID        REFERENCES public.submissions(id) ON DELETE CASCADE NOT NULL,
  fraud_type     TEXT        NOT NULL,
  reason         TEXT,
  flagged_by     UUID        REFERENCES auth.users(id),
  resolved_at    TIMESTAMPTZ,
  resolution     TEXT,
  resolved_by    UUID        REFERENCES auth.users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. AUDIT LOG
CREATE TABLE IF NOT EXISTS public.audit_log (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        REFERENCES auth.users(id),
  action      TEXT        NOT NULL,
  table_name  TEXT,
  record_id   UUID,
  old_data    JSONB,
  new_data    JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. ENABLE RLS
ALTER TABLE public.regions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log    ENABLE ROW LEVEL SECURITY;

-- 5. POLICIES
CREATE POLICY "Regions read access" ON public.regions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin/Auditor read flags" ON public.report_flags
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'auditor'));

CREATE POLICY "Admin manage flags" ON public.report_flags
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin view audit" ON public.audit_log
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- 6. PERMISSIONS
GRANT ALL ON public.regions TO service_role, authenticated;
GRANT ALL ON public.report_flags TO service_role, authenticated;
GRANT ALL ON public.audit_log TO service_role, authenticated;

