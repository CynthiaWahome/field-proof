CREATE TABLE IF NOT EXISTS public.projects (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT        NOT NULL,
  client_name TEXT        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'active',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.field_worker_projects (
  id               UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  field_worker_id  UUID    REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name             TEXT    NOT NULL,
  county           TEXT,
  subcounty        TEXT,
  ward             TEXT,
  site_name        TEXT,
  supervisor_name  TEXT,
  manager_name     TEXT,
  rate_per_sqft    NUMERIC DEFAULT 0,
  is_active        BOOLEAN DEFAULT true,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.allocations (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id      UUID        REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  field_worker_id UUID        REFERENCES auth.users(id) NOT NULL,
  supervisor_id   UUID        REFERENCES auth.users(id),
  manager_id      UUID        REFERENCES auth.users(id),
  status          TEXT        NOT NULL DEFAULT 'pending',
  start_date      DATE,
  end_date        DATE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_worker_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allocations ENABLE ROW LEVEL SECURITY;

-- projects Policies
CREATE POLICY "projects_select" ON public.projects FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "projects_admin_all" ON public.projects FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- field_worker_projects Policies
CREATE POLICY "field_worker_projects_worker_access" ON public.field_worker_projects
  FOR ALL TO authenticated USING (field_worker_id = auth.uid());
CREATE POLICY "field_worker_projects_admin_all" ON public.field_worker_projects
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- allocations Policies
CREATE POLICY "allocations_worker_select" ON public.allocations FOR SELECT USING (field_worker_id = auth.uid());
CREATE POLICY "allocations_supervisor_manager_select" ON public.allocations 
  FOR SELECT USING (supervisor_id = auth.uid() OR manager_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- Permissions
GRANT ALL ON public.projects TO service_role, authenticated;
GRANT ALL ON public.field_worker_projects TO service_role, authenticated;
GRANT ALL ON public.allocations TO service_role, authenticated;

-- Atomic function to ensure only one project is active per user
CREATE OR REPLACE FUNCTION public.activate_project(_project_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- 1. Deactivate all projects for the current authenticated user
  UPDATE public.field_worker_projects
  SET is_active = false
  WHERE field_worker_id = auth.uid();

  -- 2. Activate the specific project for this user
  UPDATE public.field_worker_projects
  SET is_active = true
  WHERE id = _project_id AND field_worker_id = auth.uid();
END;
$$;

GRANT EXECUTE ON FUNCTION public.activate_project(UUID) TO authenticated;

