-- Fix storage and database columns
-- Run in Supabase Dashboard SQL Editor

-- 1. Create photos bucket if not exists
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('photos', 'photos', true, 10485760, NULL)
ON CONFLICT (id) DO NOTHING;

-- 2. Add full_name to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;

-- 3. Add missing columns to submissions
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_phone TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS location_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS sq_feet NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS length_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS height_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS field_worker_project_id UUID;

-- 4. Grant permissions
GRANT ALL ON storage.objects TO authenticated, anon, service_role;
GRANT ALL ON public.profiles TO authenticated, anon, service_role;
GRANT ALL ON public.submissions TO authenticated, anon, service_role;
