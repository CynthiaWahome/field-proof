ALTER TABLE public.painter_projects 
ADD COLUMN county text NOT NULL DEFAULT '',
ADD COLUMN ward text DEFAULT NULL,
ADD COLUMN site_name text DEFAULT NULL;