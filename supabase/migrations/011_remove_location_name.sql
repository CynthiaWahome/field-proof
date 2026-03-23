-- Migration: Remove location_name, use county/subcounty/ward/site_name
-- Fixes: null value in column "location_name" - code uses different fields

-- Drop the location_name column if it exists
ALTER TABLE public.field_worker_projects DROP COLUMN IF EXISTS location_name;
