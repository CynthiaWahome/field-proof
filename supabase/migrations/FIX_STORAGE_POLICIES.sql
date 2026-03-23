-- Fix storage permissions - allow authenticated users to upload
-- Run this in Supabase Dashboard SQL Editor

-- Allow authenticated users to upload to photos bucket
CREATE POLICY "Allow authenticated uploads" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'photos');

-- Allow authenticated users to select from photos bucket
CREATE POLICY "Allow authenticated reads" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'photos');

-- Allow authenticated users to update photos bucket
CREATE POLICY "Allow authenticated updates" ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id = 'photos');

-- Allow authenticated users to delete from photos bucket
CREATE POLICY "Allow authenticated deletes" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'photos');

-- Also allow anon for public reads
CREATE POLICY "Allow public reads" ON storage.objects
FOR SELECT TO anon
USING (bucket_id = 'photos');
