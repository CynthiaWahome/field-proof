-- Run this SQL in your Supabase Dashboard SQL Editor
-- Fixes: column profiles.full_name does not exist

-- Add full_name column to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;

-- Grant permissions
GRANT ALL ON public.profiles TO authenticated, anon, service_role;

-- Update existing profiles to set full_name from first_name
UPDATE public.profiles SET full_name = COALESCE(first_name, '') || ' ' || COALESCE(last_name, '') WHERE full_name IS NULL;

-- Verify columns in profiles table
SELECT column_name FROM information_schema.columns WHERE table_name = 'profiles' ORDER BY ordinal_position;

-- Also check submissions columns
SELECT column_name FROM information_schema.columns WHERE table_name = 'submissions' ORDER BY ordinal_position;
