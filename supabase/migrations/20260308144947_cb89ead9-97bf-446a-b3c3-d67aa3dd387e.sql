ALTER TABLE public.painter_projects
  ADD COLUMN IF NOT EXISTS area_name text,
  ADD COLUMN IF NOT EXISTS se_name text,
  ADD COLUMN IF NOT EXISTS zsm_name text;