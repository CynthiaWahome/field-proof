-- Migration: Add subcounty column to field_worker_projects
-- Fixes: Could not find the 'subcounty' column

ALTER TABLE public.field_worker_projects 
ADD COLUMN IF NOT EXISTS subcounty TEXT;
