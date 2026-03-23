-- Run this in Supabase Dashboard SQL Editor to create storage bucket

-- Insert storage bucket for photos
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('photos', 'photos', true, 10485760, NULL)
ON CONFLICT (id) DO NOTHING;

-- Grant permissions on photos bucket
GRANT ALL ON storage.objects TO authenticated, anon, service_role;
