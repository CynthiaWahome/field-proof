-- Add CORS configuration to storage
-- Run this in Supabase Dashboard SQL Editor

-- Note: Supabase Storage doesn't have direct CORS config via SQL
-- You need to configure CORS in the Supabase Dashboard:
-- 1. Go to Storage -> Settings
-- 2. Add CORS origin for http://localhost:8081

-- For now, let's just verify the bucket exists and has proper permissions
SELECT id, name, public FROM storage.buckets WHERE name = 'photos';
