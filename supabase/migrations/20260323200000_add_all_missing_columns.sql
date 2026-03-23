-- Migration: Add all missing columns to fix submission errors
-- Created: 2026-03-23

-- Add missing columns to submissions table
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_phone TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS sq_feet NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS length_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS height_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS field_worker_project_id UUID;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS captured_at TIMESTAMPTZ;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;

-- Add missing columns to field_worker_projects table
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS county TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS subcounty TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS ward TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS supervisor_name TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS manager_name TEXT;

-- Add full_name to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;

-- Grant permissions
GRANT ALL ON public.submissions TO authenticated, anon, service_role;
GRANT ALL ON public.field_worker_projects TO authenticated, anon, service_role;
GRANT ALL ON public.profiles TO authenticated, anon, service_role;
