-- Fix all missing columns in one go
-- Run this SQL in Supabase Dashboard SQL Editor

-- 1. Add full_name to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;

-- 2. Add missing columns to submissions
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_phone TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS location_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS sq_feet NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS length_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS height_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS field_worker_project_id UUID;

-- 3. Grant permissions
GRANT ALL ON public.profiles TO authenticated, anon, service_role;
GRANT ALL ON public.submissions TO authenticated, anon, service_role;

-- Verify profiles columns
SELECT column_name FROM information_schema.columns WHERE table_name = 'profiles';

-- Verify submissions columns  
SELECT column_name FROM information_schema.columns WHERE table_name = 'submissions';
