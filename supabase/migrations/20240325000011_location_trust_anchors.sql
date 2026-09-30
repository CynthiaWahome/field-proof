-- ============================================================================
-- Location trust anchors -- roadmap Phase 0.5 (partial), issue #65
-- ============================================================================
-- The photograph is evidence: hashed by upload-photo from the bytes the server
-- actually received, immutable once written, private in storage. The location
-- and the time beside it were not. Both were whatever the device said.
--
-- A phone clock is user-settable. Android 12+ lets a user grant "Approximate"
-- location -- roughly 3 km -- which cannot demonstrate presence anywhere, and
-- was until now indistinguishable from a precise reading because the client
-- discarded accuracy entirely.
--
-- Three columns, and the important part is which side sets them:
--
--   gps_accuracy_m      the client's, a claim like captured_at
--   server_received_at  ours, taken from our own clock
--   location_imprecise  ours, computed from the claim against a threshold the
--                       client cannot read
--
-- A DEFAULT would not be enough for the latter two. A default only applies when
-- the client omits the column, and a modified client would simply send
-- `location_imprecise: false`. They are therefore assigned in a BEFORE INSERT
-- trigger, which overwrites whatever arrived.
--
-- Nothing is rejected. This app is offline-first: a submission queues on the
-- device and syncs hours later, so refusing it at sync time lands long after the
-- worker left the site, destroying real evidence of real work to punish a weak
-- signal -- which standing beside a metal wall is enough to cause. The same
-- reasoning already governs the photo hash: a mismatch is flagged, never
-- refused. A poor reading is recorded honestly and left for a reviewer to weigh.
--
-- Deliberately absent: mock-location detection, which needs Android's
-- isFromMockProvider and therefore the native build (#35) -- no browser exposes
-- it. Geofencing is absent too, and dropped rather than deferred: the only site
-- location on field_worker_projects is textual, and geocoding Kenyan ward names
-- is not dependable enough to reject a worker over.
-- ============================================================================

ALTER TABLE public.submissions
  ADD COLUMN IF NOT EXISTS gps_accuracy_m     NUMERIC,
  ADD COLUMN IF NOT EXISTS server_received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS location_imprecise BOOLEAN;

-- All three are deliberately nullable, including the flag.
--
-- Rows written before this migration have no accuracy, were never assessed, and
-- were received at a time nobody recorded. Backfilling `false` would assert they
-- were precise; backfilling `now()` would assert they arrived today. Both are
-- fabrications about evidence. NULL says what is true: not known.
COMMENT ON COLUMN public.submissions.gps_accuracy_m IS
  'Radius of 68% confidence in metres, as reported by the device. A claim, like captured_at. NULL means the device sent none.';
COMMENT ON COLUMN public.submissions.server_received_at IS
  'When this row reached the database, from the database''s clock. Set by trigger and never accepted from a client. NULL on rows predating 20240325000011.';
COMMENT ON COLUMN public.submissions.location_imprecise IS
  'TRUE when gps_accuracy_m is absent or coarser than the server-side threshold. Computed by trigger, never accepted from a client. NULL means never assessed.';

-- ---------------------------------------------------------------------------
-- The anchors
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_submission_trust_anchors()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- 100 m is comfortably achievable outdoors on an ordinary handset, and far
  -- finer than Android's "Approximate" permission at roughly 3 km.
  --
  -- It lives here rather than in the client bundle on purpose: anything shipped
  -- to the device is readable by the person being measured, including the bar
  -- they are being measured against. The client has its own limit for warning a
  -- worker before they leave a site, but that one is a courtesy and this one is
  -- the record. Tuning this is a migration, which is auditable and needs no app
  -- release.
  _max_accuracy_m CONSTANT NUMERIC := 100;
BEGIN
  -- Our clock, unconditionally. captured_at keeps its meaning -- what the
  -- device asserted -- and the two disagreeing is itself worth seeing.
  --
  -- clock_timestamp() rather than now(): now() returns the transaction's start
  -- time, so a long-running or batched transaction would stamp a receipt time
  -- earlier than the row actually arrived. For a column whose entire purpose is
  -- to be the moment of arrival, that is the wrong reading.
  NEW.server_received_at := clock_timestamp();

  -- Flagged unless the reading is both present and usable.
  --
  -- Absent accuracy counts as imprecise: a client avoiding the flag by omitting
  -- the field should not be rewarded, and an old queued record is better
  -- described as unproven than as fine.
  --
  -- A non-positive accuracy counts too. The Geolocation spec defines it as a
  -- non-negative radius, so zero or below is not a precise reading -- it is a
  -- broken or fabricated one, and `-1` would otherwise have slipped through as
  -- "better than the threshold".
  --
  -- And accuracy without coordinates is meaningless. A row claiming 10 m while
  -- carrying no latitude or longitude would have read as precise while placing
  -- nobody anywhere.
  NEW.location_imprecise := (
    NEW.gps_accuracy_m IS NULL
    OR NEW.gps_accuracy_m <= 0
    OR NEW.gps_accuracy_m > _max_accuracy_m
    OR NEW.latitude IS NULL
    OR NEW.longitude IS NULL
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_submission_trust_anchors ON public.submissions;
CREATE TRIGGER trg_set_submission_trust_anchors
  BEFORE INSERT ON public.submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_submission_trust_anchors();

-- ---------------------------------------------------------------------------
-- Extend the immutability guard to cover them
-- ---------------------------------------------------------------------------
-- 20240325000008 lists protected columns one by one, so a column it does not
-- name stays editable. An editable server_received_at or location_imprecise
-- would make this entire migration decorative: whoever wanted a clean record
-- would simply insert honestly and update afterwards.
--
-- Reproduced in full rather than patched, because that is how a function is
-- replaced in Postgres. The only difference from 20240325000008 is the three
-- lines below the submitted_at check.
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
  IF NEW.gps_accuracy_m            IS DISTINCT FROM OLD.gps_accuracy_m            THEN _changed := array_append(_changed, 'gps_accuracy_m');            END IF;
  IF NEW.server_received_at        IS DISTINCT FROM OLD.server_received_at        THEN _changed := array_append(_changed, 'server_received_at');        END IF;
  IF NEW.location_imprecise        IS DISTINCT FROM OLD.location_imprecise        THEN _changed := array_append(_changed, 'location_imprecise');        END IF;

  IF array_length(_changed, 1) > 0 THEN
    RAISE EXCEPTION
      'Submission evidence is immutable. Attempted to change: %. Record a new submission instead.',
      array_to_string(_changed, ', ');
  END IF;

  RETURN NEW;
END;
$$;
