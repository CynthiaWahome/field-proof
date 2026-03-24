-- Check if photos bucket exists, if not create it
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('photos', 'photos', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Grant permissions
GRANT ALL ON storage.objects TO authenticated, anon, service_role;

-- Verify bucket exists
SELECT id, name, public FROM storage.buckets WHERE name = 'photos';
