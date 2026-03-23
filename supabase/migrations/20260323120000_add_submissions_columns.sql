-- Migration: Add missing columns to submissions table
-- Fixes: 400 Bad Request - table schema doesn't match code

-- Add missing columns
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_phone TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS location_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS sq_feet NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS length_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS height_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS field_worker_project_id UUID;

-- Rename photo_url to before_photo_url if needed, or keep both
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS before_photo_url TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS after_photo_url TEXT;

-- Add location columns if not exist
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

-- Add entry number if not exists
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS entry_number INTEGER DEFAULT 1;

-- Make field_worker_project_id a proper foreign key
ALTER TABLE public.submissions ADD CONSTRAINT fk_field_worker_project 
  FOREIGN KEY (field_worker_project_id) REFERENCES public.field_worker_projects(id) ON DELETE SET NULL;

-- Grant permissions
GRANT ALL ON public.submissions TO authenticated, anon, service_role;
