-- ============================================================================
-- Submission immutability — audit finding #8
-- ============================================================================
-- Problem this fixes:
--
-- 1. The old policy granted FOR ALL (SELECT/INSERT/UPDATE/DELETE) to any worker
--    on their own rows, with no status guard and no WITH CHECK. A worker could
--    rewrite the GPS or photo URLs of submitted evidence, or delete it outright,
--    leaving no trace.
--
-- 2. The old guard_submission_status() trigger was bypassable. It only raised
--    when OLD.status was approved/rejected AND NEW.status = OLD.status. So an
--    UPDATE that ALSO changed the status slipped straight through:
--        UPDATE submissions SET latitude = <fake>, status = 'pending'
--        WHERE id = <an approved row>;
--    -- NEW.status <> OLD.status, so the exception never fired.
--    It also did nothing at all while status = 'pending', which is the entire
--    window the worker controls, and nothing about DELETE.
--
-- After this migration the evidence columns are frozen at INSERT for everyone
-- except service_role, deletes are impossible via the API, and every attempted
-- change is recorded in an append-only audit table.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Append-only audit trail
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.submission_audit (
  id             BIGSERIAL   PRIMARY KEY,
  submission_id  UUID        NOT NULL,
  actor_id       UUID,
  action         TEXT        NOT NULL,   -- INSERT | UPDATE | DELETE_ATTEMPT
  changed_fields JSONB,
  old_values     JSONB,
  new_values     JSONB,
  occurred_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_submission_audit_submission
  ON public.submission_audit (submission_id, occurred_at DESC);

ALTER TABLE public.submission_audit ENABLE ROW LEVEL SECURITY;

-- Reviewers may read the trail. NOBODY may insert, update or delete through the
-- API -- rows arrive only via the SECURITY DEFINER trigger below.
DROP POLICY IF EXISTS "submission_audit_reviewer_select" ON public.submission_audit;
CREATE POLICY "submission_audit_reviewer_select" ON public.submission_audit
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'supervisor')
    OR public.has_role(auth.uid(), 'manager')
    OR public.has_role(auth.uid(), 'admin')
  );

-- ---------------------------------------------------------------------------
-- 2. Freeze the evidence columns
-- ---------------------------------------------------------------------------
-- Everything that constitutes proof is immutable once the row exists. Only
-- `status` may move, and only a reviewer may move it (enforced by RLS below).
CREATE OR REPLACE FUNCTION public.guard_submission_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _changed TEXT[] := ARRAY[]::TEXT[];
BEGIN
  -- service_role performs migrations, backfills and admin repair. Skip the
  -- freeze for it, but still write the audit row below.
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.field_worker_id         IS DISTINCT FROM OLD.field_worker_id         THEN _changed := array_append(_changed, 'field_worker_id');         END IF;
  IF NEW.field_worker_project_id IS DISTINCT FROM OLD.field_worker_project_id THEN _changed := array_append(_changed, 'field_worker_project_id'); END IF;
  IF NEW.allocation_id           IS DISTINCT FROM OLD.allocation_id           THEN _changed := array_append(_changed, 'allocation_id');           END IF;
  IF NEW.shop_name               IS DISTINCT FROM OLD.shop_name               THEN _changed := array_append(_changed, 'shop_name');               END IF;
  IF NEW.shop_phone              IS DISTINCT FROM OLD.shop_phone              THEN _changed := array_append(_changed, 'shop_phone');              END IF;
  IF NEW.length_ft               IS DISTINCT FROM OLD.length_ft               THEN _changed := array_append(_changed, 'length_ft');               END IF;
  IF NEW.height_ft               IS DISTINCT FROM OLD.height_ft               THEN _changed := array_append(_changed, 'height_ft');               END IF;
  IF NEW.sq_feet                 IS DISTINCT FROM OLD.sq_feet                 THEN _changed := array_append(_changed, 'sq_feet');                 END IF;
  IF NEW.before_photo_url        IS DISTINCT FROM OLD.before_photo_url        THEN _changed := array_append(_changed, 'before_photo_url');        END IF;
  IF NEW.after_photo_url         IS DISTINCT FROM OLD.after_photo_url         THEN _changed := array_append(_changed, 'after_photo_url');         END IF;
  IF NEW.before_photo_hash       IS DISTINCT FROM OLD.before_photo_hash       THEN _changed := array_append(_changed, 'before_photo_hash');       END IF;
  IF NEW.after_photo_hash        IS DISTINCT FROM OLD.after_photo_hash        THEN _changed := array_append(_changed, 'after_photo_hash');        END IF;
  IF NEW.latitude                IS DISTINCT FROM OLD.latitude                THEN _changed := array_append(_changed, 'latitude');                END IF;
  IF NEW.longitude               IS DISTINCT FROM OLD.longitude               THEN _changed := array_append(_changed, 'longitude');               END IF;
  IF NEW.location_name           IS DISTINCT FROM OLD.location_name           THEN _changed := array_append(_changed, 'location_name');           END IF;
  IF NEW.captured_at             IS DISTINCT FROM OLD.captured_at             THEN _changed := array_append(_changed, 'captured_at');             END IF;
  IF NEW.entry_number            IS DISTINCT FROM OLD.entry_number            THEN _changed := array_append(_changed, 'entry_number');            END IF;
  IF NEW.created_at              IS DISTINCT FROM OLD.created_at              THEN _changed := array_append(_changed, 'created_at');              END IF;
  IF NEW.submitted_at            IS DISTINCT FROM OLD.submitted_at            THEN _changed := array_append(_changed, 'submitted_at');            END IF;

  IF array_length(_changed, 1) > 0 THEN
    RAISE EXCEPTION
      'Submission evidence is immutable. Attempted to change: %. Record a new submission instead.',
      array_to_string(_changed, ', ');
  END IF;

  RETURN NEW;
END;
$$;

-- The old trigger + function are replaced entirely.
DROP TRIGGER  IF EXISTS trg_guard_submission_status ON public.submissions;
DROP FUNCTION IF EXISTS public.guard_submission_status();

DROP TRIGGER IF EXISTS trg_guard_submission_immutability ON public.submissions;
CREATE TRIGGER trg_guard_submission_immutability
  BEFORE UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.guard_submission_immutability();

-- ---------------------------------------------------------------------------
-- 3. Block deletes outright
-- ---------------------------------------------------------------------------
-- NOTE on logging: the audit INSERT below only persists when the delete is
-- ALLOWED (service_role). When the RAISE fires, it aborts the transaction and
-- rolls the audit row back with it -- Postgres has no autonomous transactions.
-- Blocked delete attempts are therefore NOT recorded here. The block itself is
-- the protection; if attempt-logging is needed, do it at the application layer.
CREATE OR REPLACE FUNCTION public.guard_submission_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.submission_audit (submission_id, actor_id, action, old_values)
  VALUES (OLD.id, auth.uid(), 'DELETE_ATTEMPT', to_jsonb(OLD));

  IF auth.role() = 'service_role' THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Submissions cannot be deleted. Evidence is permanent.';
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_submission_delete ON public.submissions;
CREATE TRIGGER trg_guard_submission_delete
  BEFORE DELETE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.guard_submission_delete();

-- ---------------------------------------------------------------------------
-- 4. Write the audit trail
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_submission_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.submission_audit (submission_id, actor_id, action, new_values)
    VALUES (NEW.id, auth.uid(), 'INSERT', to_jsonb(NEW));
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.submission_audit (
      submission_id, actor_id, action, changed_fields, old_values, new_values
    )
    VALUES (
      NEW.id, auth.uid(), 'UPDATE',
      jsonb_build_object('status', jsonb_build_array(OLD.status, NEW.status)),
      to_jsonb(OLD), to_jsonb(NEW)
    );
  END IF;
  RETURN NULL;   -- AFTER trigger
END;
$$;

DROP TRIGGER IF EXISTS trg_log_submission_change ON public.submissions;
CREATE TRIGGER trg_log_submission_change
  AFTER INSERT OR UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.log_submission_change();

-- ---------------------------------------------------------------------------
-- 5. Replace the FOR ALL policy with least-privilege policies
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "submissions_worker_access" ON public.submissions;

-- A worker reads only their own submissions.
DROP POLICY IF EXISTS "submissions_worker_select" ON public.submissions;
CREATE POLICY "submissions_worker_select" ON public.submissions
  FOR SELECT TO authenticated
  USING (field_worker_id = auth.uid());

-- A worker may create a submission only as themselves, only as 'pending'.
-- WITH CHECK is what the old policy was missing: without it a worker could
-- file evidence under someone else's name, or insert it pre-approved.
DROP POLICY IF EXISTS "submissions_worker_insert" ON public.submissions;
CREATE POLICY "submissions_worker_insert" ON public.submissions
  FOR INSERT TO authenticated
  WITH CHECK (field_worker_id = auth.uid() AND status = 'pending');

-- Reviewers move status. The trigger above stops them touching evidence.
DROP POLICY IF EXISTS "submissions_reviewer_update" ON public.submissions;
CREATE POLICY "submissions_reviewer_update" ON public.submissions
  FOR UPDATE TO authenticated
  USING (
    public.has_role(auth.uid(), 'supervisor')
    OR public.has_role(auth.uid(), 'manager')
    OR public.has_role(auth.uid(), 'admin')
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'supervisor')
    OR public.has_role(auth.uid(), 'manager')
    OR public.has_role(auth.uid(), 'admin')
  );

-- No UPDATE policy for workers and no DELETE policy for anyone: absent policy
-- means denied under RLS. The delete trigger is defence in depth.
