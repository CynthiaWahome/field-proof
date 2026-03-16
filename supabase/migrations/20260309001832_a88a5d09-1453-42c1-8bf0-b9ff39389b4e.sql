-- Fix duplicate outlet numbers per project and prevent future collisions
-- (Also sanitizes any invalid phone numbers that currently block updates due to validation triggers.)

BEGIN;

-- 0) Sanitize invalid phone numbers so UPDATEs don't fail validation
UPDATE public.submissions
SET shop_phone = NULL
WHERE shop_phone IS NOT NULL
  AND trim(shop_phone) <> ''
  AND regexp_replace(trim(shop_phone), '[\s\-]', '', 'g') !~ '^(\+?254|0)[17]\d{8}$';

-- Normalize valid phones (remove spaces/hyphens)
UPDATE public.submissions
SET shop_phone = regexp_replace(trim(shop_phone), '[\s\-]', '', 'g')
WHERE shop_phone IS NOT NULL
  AND trim(shop_phone) <> ''
  AND regexp_replace(trim(shop_phone), '[\s\-]', '', 'g') ~ '^(\+?254|0)[17]\d{8}$'
  AND shop_phone <> regexp_replace(trim(shop_phone), '[\s\-]', '', 'g');

-- 1) Backfill entry_number to be sequential per (painter_id, painter_project_id)
WITH ranked AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY painter_id, painter_project_id
      ORDER BY COALESCE(captured_at, created_at) ASC, created_at ASC, id ASC
    ) AS rn
  FROM public.submissions
  WHERE painter_project_id IS NOT NULL
)
UPDATE public.submissions s
SET entry_number = r.rn
FROM ranked r
WHERE s.id = r.id
  AND s.entry_number IS DISTINCT FROM r.rn;

-- 2) Ensure inserts that omit entry_number don't default to 1 (which causes duplicates)
ALTER TABLE public.submissions
  ALTER COLUMN entry_number SET DEFAULT 0;

-- 3) Prevent duplicate entry_number per project going forward
CREATE UNIQUE INDEX IF NOT EXISTS submissions_unique_entry_per_project
  ON public.submissions (painter_project_id, painter_id, entry_number)
  WHERE painter_project_id IS NOT NULL;

-- 4) Assign entry_number atomically on the backend when it's missing/0
CREATE OR REPLACE FUNCTION public.assign_submission_entry_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _lock_key bigint;
  _next integer;
BEGIN
  -- Only enforce numbering within a project
  IF NEW.painter_project_id IS NULL THEN
    IF NEW.entry_number IS NULL THEN
      NEW.entry_number := 0;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.entry_number IS NULL OR NEW.entry_number <= 0 THEN
    _lock_key := hashtextextended(NEW.painter_id::text || ':' || NEW.painter_project_id::text, 0);
    PERFORM pg_advisory_xact_lock(_lock_key);

    SELECT COALESCE(MAX(entry_number), 0) + 1
      INTO _next
    FROM public.submissions
    WHERE painter_id = NEW.painter_id
      AND painter_project_id = NEW.painter_project_id;

    NEW.entry_number := _next;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_submission_entry_number ON public.submissions;
CREATE TRIGGER trg_assign_submission_entry_number
BEFORE INSERT ON public.submissions
FOR EACH ROW
EXECUTE FUNCTION public.assign_submission_entry_number();

COMMIT;