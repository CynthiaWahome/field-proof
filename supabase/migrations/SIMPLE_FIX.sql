-- Simple fix: Add all missing columns at once
-- Copy and run this in Supabase Dashboard SQL Editor

DO $$
BEGIN
  -- Add columns to submissions if they don't exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'submissions' AND column_name = 'shop_name') THEN
    ALTER TABLE submissions ADD COLUMN shop_name TEXT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'submissions' AND column_name = 'shop_phone') THEN
    ALTER TABLE submissions ADD COLUMN shop_phone TEXT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'submissions' AND column_name = 'sq_feet') THEN
    ALTER TABLE submissions ADD COLUMN sq_feet NUMERIC(10,2);
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'submissions' AND column_name = 'length_ft') THEN
    ALTER TABLE submissions ADD COLUMN length_ft NUMERIC(10,2);
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'submissions' AND column_name = 'height_ft') THEN
    ALTER TABLE submissions ADD COLUMN height_ft NUMERIC(10,2);
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'submissions' AND column_name = 'field_worker_project_id') THEN
    ALTER TABLE submissions ADD COLUMN field_worker_project_id UUID;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'submissions' AND column_name = 'captured_at') THEN
    ALTER TABLE submissions ADD COLUMN captured_at TIMESTAMPTZ;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'submissions' AND column_name = 'submitted_at') THEN
    ALTER TABLE submissions ADD COLUMN submitted_at TIMESTAMPTZ;
  END IF;
  
  -- Add columns to field_worker_projects
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'field_worker_projects' AND column_name = 'county') THEN
    ALTER TABLE field_worker_projects ADD COLUMN county TEXT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'field_worker_projects' AND column_name = 'subcounty') THEN
    ALTER TABLE field_worker_projects ADD COLUMN subcounty TEXT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'field_worker_projects' AND column_name = 'ward') THEN
    ALTER TABLE field_worker_projects ADD COLUMN ward TEXT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'field_worker_projects' AND column_name = 'supervisor_name') THEN
    ALTER TABLE field_worker_projects ADD COLUMN supervisor_name TEXT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'field_worker_projects' AND column_name = 'manager_name') THEN
    ALTER TABLE field_worker_projects ADD COLUMN manager_name TEXT;
  END IF;
  
  -- Add full_name to profiles
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'full_name') THEN
    ALTER TABLE profiles ADD COLUMN full_name TEXT;
  END IF;
END $$;

-- Grant permissions
GRANT ALL ON submissions TO authenticated, anon, service_role;
GRANT ALL ON field_worker_projects TO authenticated, anon, service_role;
GRANT ALL ON profiles TO authenticated, anon, service_role;
