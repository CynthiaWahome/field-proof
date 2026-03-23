-- Run this SQL in your Supabase Dashboard SQL Editor
-- Fixes: column submissions.shop_name does not exist

-- Add missing columns to submissions table
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_phone TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS location_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS sq_feet NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS length_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS height_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS field_worker_project_id UUID;

-- Grant permissions
GRANT ALL ON public.submissions TO authenticated, anon, service_role;

-- Verify columns were added
SELECT column_name FROM information_schema.columns WHERE table_name = 'submissions' ORDER BY ordinal_position;
