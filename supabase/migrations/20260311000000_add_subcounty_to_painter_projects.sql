-- Add subcounty to painter_projects table
ALTER TABLE public.painter_projects 
ADD COLUMN IF NOT EXISTS subcounty text DEFAULT NULL;

-- Update validation function to include subcounty
CREATE OR REPLACE FUNCTION public.validate_painter_project_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF trim(NEW.name) = '' THEN
    RAISE EXCEPTION 'Project name is required.';
  END IF;

  IF trim(NEW.county) = '' THEN
    RAISE EXCEPTION 'County is required.';
  END IF;

  -- Normalize: trim all text fields
  NEW.name := trim(NEW.name);
  NEW.county := trim(NEW.county);
  NEW.location_name := trim(COALESCE(NEW.county, ''));
  NEW.subcounty := NULLIF(trim(COALESCE(NEW.subcounty, '')), '');
  NEW.ward := NULLIF(trim(COALESCE(NEW.ward, '')), '');
  NEW.site_name := NULLIF(trim(COALESCE(NEW.site_name, '')), '');
  NEW.se_name := NULLIF(trim(COALESCE(NEW.se_name, '')), '');
  NEW.zsm_name := NULLIF(trim(COALESCE(NEW.zsm_name, '')), '');
  NEW.area_name := NULL;

  RETURN NEW;
END;
$$;

-- Recreate trigger
DROP TRIGGER IF EXISTS trg_validate_painter_project_fields ON public.painter_projects;
CREATE TRIGGER trg_validate_painter_project_fields
  BEFORE INSERT OR UPDATE ON public.painter_projects
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_painter_project_fields();
