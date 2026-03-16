ALTER TABLE public.report_flags
  ADD COLUMN IF NOT EXISTS fraud_type text DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS resolution text,
  ADD COLUMN IF NOT EXISTS resolved_by uuid;