-- ============================================================================
-- client_events -- durable diagnostics for client-side failures (issue #60)
-- ============================================================================
-- Thirty console.* calls in src/ printed to the visitor's browser console and
-- were transmitted nowhere. A tester hitting a bug on a phone produced no
-- record at all: the output died with the tab. This table is where that trail
-- goes instead.
--
-- Deliberately NOT audit_log (20240325000006). That table is evidence -- who
-- changed which record -- and is read as part of trusting a submission. These
-- rows are debugging exhaust: high volume, low value, safe to delete. Mixing
-- them would make the evidence trail noisy and the retention policy for one
-- apply to the other.
--
-- What must never land here: GPS coordinates, photo bytes, signed URLs, access
-- tokens. The accuracy of a location reading is diagnostic; the position is the
-- product's sensitive data and belongs only on the submission. Enforced in
-- src/lib/logger.ts, because SQL cannot inspect the shape of a JSONB blob
-- cheaply enough to police it here.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.client_events (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),

  -- NOT NULL is a design constraint, not an oversight. Writing a row requires a
  -- session, so a failed login cannot be recorded here -- there is no user to
  -- attribute it to, and an anonymous INSERT policy would be a public write
  -- endpoint on production. Those stay in the client's local buffer and flush
  -- once a session exists; Supabase's own Auth logs cover the server half.
  user_id      UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Groups every line from one page session, so a failure can be read as a
  -- sequence rather than an isolated string.
  session_id   TEXT        NOT NULL,

  level        TEXT        NOT NULL CHECK (level IN ('debug', 'info', 'warn', 'error')),
  event        TEXT        NOT NULL,
  message      TEXT,
  context      JSONB       NOT NULL DEFAULT '{}'::jsonb,

  app_version  TEXT,
  user_agent   TEXT,

  -- Same distinction the evidence path already makes: the device clock is a
  -- claim -- phone clocks are user-settable -- and the server stamp is the one
  -- to order by. Keeping both means a spoofed or merely wrong client clock is
  -- visible as a gap rather than silently reordering the trail.
  occurred_at  TIMESTAMPTZ NOT NULL,
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Admin triage: newest first for one user.
CREATE INDEX IF NOT EXISTS client_events_user_received_idx
  ON public.client_events (user_id, received_at DESC);

-- Reading one session's trail in order, which is the actual debugging motion.
CREATE INDEX IF NOT EXISTS client_events_session_idx
  ON public.client_events (session_id, occurred_at);

ALTER TABLE public.client_events ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Writes
-- ---------------------------------------------------------------------------
-- A client may append its own rows and nothing else. WITH CHECK on user_id is
-- what stops one worker writing entries attributed to another.
DROP POLICY IF EXISTS "client_events_insert_own" ON public.client_events;
CREATE POLICY "client_events_insert_own" ON public.client_events
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------
-- Admin only. A worker's diagnostics can name projects, sites and colleagues;
-- there is no reason for one worker to read another's, and no reason for a
-- worker to read their own from the server when the local buffer already has it.
DROP POLICY IF EXISTS "client_events_admin_read" ON public.client_events;
CREATE POLICY "client_events_admin_read" ON public.client_events
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- ---------------------------------------------------------------------------
-- Deliberately absent: UPDATE and DELETE for `authenticated`.
-- ---------------------------------------------------------------------------
-- Under RLS an absent policy denies. A log nobody can edit is worth more than
-- one they can, and cleanup is a service-role job.
--
-- Retention is NOT solved here. These rows grow without bound and a noisy bug
-- can write a lot of them quickly; the client rate-limits itself, which is a
-- courtesy rather than a guarantee. A retention window belongs with the rest of
-- the storage-economics work (roadmap Phase 6) once there is real volume to
-- size it against.

GRANT INSERT, SELECT ON public.client_events TO authenticated;
GRANT ALL    ON public.client_events TO service_role;
