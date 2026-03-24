-- Migration: Create field_worker_projects table
-- This table tracks projects assigned to field workers

CREATE TABLE IF NOT EXISTS public.field_worker_projects (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  field_worker_id UUID        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name            TEXT        NOT NULL,
  location_name   TEXT        NOT NULL,
  site_name       TEXT,
  county          TEXT        NOT NULL DEFAULT '',
  subcounty       TEXT,
  ward            TEXT,
  area_name       TEXT,
  rate_per_sqft   NUMERIC(10,2),
  se_name         TEXT,
  zsm_name        TEXT,
  is_active       BOOLEAN     DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.field_worker_projects ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Workers can only see their own projects
CREATE POLICY "Workers can view own projects" ON public.field_worker_projects
  FOR SELECT USING (auth.uid() = field_worker_id);

CREATE POLICY "Workers can insert own projects" ON public.field_worker_projects
  FOR INSERT WITH CHECK (auth.uid() = field_worker_id);

CREATE POLICY "Workers can update own projects" ON public.field_worker_projects
  FOR UPDATE USING (auth.uid() = field_worker_id);

CREATE POLICY "Workers can delete own projects" ON public.field_worker_projects
  FOR DELETE USING (auth.uid() = field_worker_id);

-- Allow service_role full access (for admin operations)
CREATE POLICY "Service role can do everything" ON public.field_worker_projects
  FOR ALL USING (auth.jwt() ->> 'role' = 'service_role');

COMMENT ON TABLE public.field_worker_projects IS 'Projects assigned to field workers - each worker can have multiple projects';
