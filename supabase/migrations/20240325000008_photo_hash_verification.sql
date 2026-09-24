-- ============================================================================
-- Photo hash verification -- audit finding #9
-- ============================================================================
-- `before_photo_hash` / `after_photo_hash` already existed but were never
-- written to: the hash was computed on the device and discarded at the mapper.
--
-- Those two columns now hold the hash computed by the `upload-photo` Edge
-- Function from the bytes it actually received. They are authoritative.
--
-- The device's own hash is recorded separately. It is useful -- a disagreement
-- is a signal worth surfacing -- but it is a claim, not evidence, because the
-- device controls both the photo and the number describing it.
-- ============================================================================

ALTER TABLE public.submissions
  ADD COLUMN IF NOT EXISTS before_photo_client_hash TEXT,
  ADD COLUMN IF NOT EXISTS after_photo_client_hash  TEXT,
  ADD COLUMN IF NOT EXISTS photo_hash_mismatch      BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.submissions.before_photo_hash IS
  'SHA-256 computed server-side by the upload-photo Edge Function from the received bytes. Authoritative.';
COMMENT ON COLUMN public.submissions.before_photo_client_hash IS
  'SHA-256 reported by the device. A claim, not evidence -- never treat as authoritative.';
COMMENT ON COLUMN public.submissions.photo_hash_mismatch IS
  'True when a device-reported hash disagreed with the server-computed hash. Flagged for review, not rejected.';

-- Reviewers filter on this; it should stay rare, so a partial index is enough.
CREATE INDEX IF NOT EXISTS idx_submissions_hash_mismatch
  ON public.submissions (submitted_at DESC)
  WHERE photo_hash_mismatch;

-- ---------------------------------------------------------------------------
-- Extend the immutability freeze to the new columns
-- ---------------------------------------------------------------------------
-- 20240325000007 froze the evidence columns by listing them explicitly, so
-- columns added later are mutable until named here. These three are evidence.
CREATE OR REPLACE FUNCTION public.guard_submission_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _changed TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.field_worker_id           IS DISTINCT FROM OLD.field_worker_id           THEN _changed := array_append(_changed, 'field_worker_id');           END IF;
  IF NEW.field_worker_project_id   IS DISTINCT FROM OLD.field_worker_project_id   THEN _changed := array_append(_changed, 'field_worker_project_id');   END IF;
  IF NEW.allocation_id             IS DISTINCT FROM OLD.allocation_id             THEN _changed := array_append(_changed, 'allocation_id');             END IF;
  IF NEW.shop_name                 IS DISTINCT FROM OLD.shop_name                 THEN _changed := array_append(_changed, 'shop_name');                 END IF;
  IF NEW.shop_phone                IS DISTINCT FROM OLD.shop_phone                THEN _changed := array_append(_changed, 'shop_phone');                END IF;
  IF NEW.length_ft                 IS DISTINCT FROM OLD.length_ft                 THEN _changed := array_append(_changed, 'length_ft');                 END IF;
  IF NEW.height_ft                 IS DISTINCT FROM OLD.height_ft                 THEN _changed := array_append(_changed, 'height_ft');                 END IF;
  IF NEW.sq_feet                   IS DISTINCT FROM OLD.sq_feet                   THEN _changed := array_append(_changed, 'sq_feet');                   END IF;
  IF NEW.before_photo_url          IS DISTINCT FROM OLD.before_photo_url          THEN _changed := array_append(_changed, 'before_photo_url');          END IF;
  IF NEW.after_photo_url           IS DISTINCT FROM OLD.after_photo_url           THEN _changed := array_append(_changed, 'after_photo_url');           END IF;
  IF NEW.before_photo_hash         IS DISTINCT FROM OLD.before_photo_hash         THEN _changed := array_append(_changed, 'before_photo_hash');         END IF;
  IF NEW.after_photo_hash          IS DISTINCT FROM OLD.after_photo_hash          THEN _changed := array_append(_changed, 'after_photo_hash');          END IF;
  IF NEW.before_photo_client_hash  IS DISTINCT FROM OLD.before_photo_client_hash  THEN _changed := array_append(_changed, 'before_photo_client_hash');  END IF;
  IF NEW.after_photo_client_hash   IS DISTINCT FROM OLD.after_photo_client_hash   THEN _changed := array_append(_changed, 'after_photo_client_hash');   END IF;
  IF NEW.photo_hash_mismatch       IS DISTINCT FROM OLD.photo_hash_mismatch       THEN _changed := array_append(_changed, 'photo_hash_mismatch');       END IF;
  IF NEW.latitude                  IS DISTINCT FROM OLD.latitude                  THEN _changed := array_append(_changed, 'latitude');                  END IF;
  IF NEW.longitude                 IS DISTINCT FROM OLD.longitude                 THEN _changed := array_append(_changed, 'longitude');                 END IF;
  IF NEW.location_name             IS DISTINCT FROM OLD.location_name             THEN _changed := array_append(_changed, 'location_name');             END IF;
  IF NEW.captured_at               IS DISTINCT FROM OLD.captured_at               THEN _changed := array_append(_changed, 'captured_at');               END IF;
  IF NEW.entry_number              IS DISTINCT FROM OLD.entry_number              THEN _changed := array_append(_changed, 'entry_number');              END IF;
  IF NEW.created_at                IS DISTINCT FROM OLD.created_at                THEN _changed := array_append(_changed, 'created_at');                END IF;
  IF NEW.submitted_at              IS DISTINCT FROM OLD.submitted_at              THEN _changed := array_append(_changed, 'submitted_at');              END IF;

  IF array_length(_changed, 1) > 0 THEN
    RAISE EXCEPTION
      'Submission evidence is immutable. Attempted to change: %. Record a new submission instead.',
      array_to_string(_changed, ', ');
  END IF;

  RETURN NEW;
END;
$$;
