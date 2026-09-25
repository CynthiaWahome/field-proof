-- ============================================================================
-- Private photos bucket -- audit finding #10
-- ============================================================================
-- The bucket was public. Every site photograph and every approver signature
-- was readable by anyone holding the URL: no authentication, no expiry. For a
-- product built on verified evidence of work at client premises, those are
-- GPS-tagged photographs of customers' property.
--
-- This also turns the upload-photo Edge Function from a convention into a
-- constraint. 20240325000004 granted authenticated users direct INSERT on the
-- bucket, so a worker could PUT straight past the function and leave no hash.
-- Dropping that policy means the only writer is the service role, which only
-- the function holds.
-- ============================================================================

UPDATE storage.buckets SET public = false WHERE id = 'photos';

-- Old policies. "Public Access" is the finding; the INSERT policy is the
-- bypass around the hashing chokepoint.
DROP POLICY IF EXISTS "Public Access"                        ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload photos" ON storage.objects;

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------
-- Object keys are `<user-uuid>/...`, so the first path segment is the owner.
-- storage.foldername() splits the key; [1] is that first segment.
DROP POLICY IF EXISTS "photos_owner_read" ON storage.objects;
CREATE POLICY "photos_owner_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Reviewers read everything in the bucket: approving a submission means
-- looking at its photographs, and signing means reading prior signatures.
DROP POLICY IF EXISTS "photos_reviewer_read" ON storage.objects;
CREATE POLICY "photos_reviewer_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'photos'
    AND (
      public.has_role(auth.uid(), 'supervisor')
      OR public.has_role(auth.uid(), 'manager')
      OR public.has_role(auth.uid(), 'admin')
    )
  );

-- ---------------------------------------------------------------------------
-- Writes
-- ---------------------------------------------------------------------------
-- Deliberately absent: no INSERT, UPDATE or DELETE policy for `authenticated`.
-- Under RLS an absent policy denies, so the only writer left is the service
-- role, which bypasses RLS and is held solely by the upload-photo Edge
-- Function. Evidence therefore cannot enter storage without being hashed on
-- arrival, and cannot be replaced or removed once there.
