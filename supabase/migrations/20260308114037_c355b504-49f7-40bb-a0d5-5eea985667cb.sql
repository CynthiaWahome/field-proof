ALTER TABLE public.submissions
  ADD COLUMN IF NOT EXISTS before_photo_hash text,
  ADD COLUMN IF NOT EXISTS after_photo_hash text;