
-- Validate painter_projects fields (matches projectSchema)
CREATE OR REPLACE FUNCTION public.validate_painter_project_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  -- Name required, max 100
  IF trim(COALESCE(NEW.name, '')) = '' THEN
    RAISE EXCEPTION 'Project name is required.';
  END IF;
  IF length(trim(NEW.name)) > 100 THEN
    RAISE EXCEPTION 'Project name must be under 100 characters.';
  END IF;
  NEW.name := trim(NEW.name);

  -- County required, max 100
  IF trim(COALESCE(NEW.county, '')) = '' THEN
    RAISE EXCEPTION 'County is required.';
  END IF;
  IF length(trim(NEW.county)) > 100 THEN
    RAISE EXCEPTION 'County must be under 100 characters.';
  END IF;
  NEW.county := trim(NEW.county);
  NEW.location_name := trim(COALESCE(NEW.county, ''));

  -- Ward optional, max 100
  IF NEW.ward IS NOT NULL AND length(trim(NEW.ward)) > 100 THEN
    RAISE EXCEPTION 'Ward must be under 100 characters.';
  END IF;
  NEW.ward := NULLIF(trim(COALESCE(NEW.ward, '')), '');

  -- Site name optional, max 150
  IF NEW.site_name IS NOT NULL AND length(trim(NEW.site_name)) > 150 THEN
    RAISE EXCEPTION 'Site name must be under 150 characters.';
  END IF;
  NEW.site_name := NULLIF(trim(COALESCE(NEW.site_name, '')), '');

  -- Supervisor name optional, max 100
  IF NEW.se_name IS NOT NULL AND length(trim(NEW.se_name)) > 100 THEN
    RAISE EXCEPTION 'Supervisor name must be under 100 characters.';
  END IF;
  NEW.se_name := NULLIF(trim(COALESCE(NEW.se_name, '')), '');

  -- Manager name optional, max 100
  IF NEW.zsm_name IS NOT NULL AND length(trim(NEW.zsm_name)) > 100 THEN
    RAISE EXCEPTION 'Manager name must be under 100 characters.';
  END IF;
  NEW.zsm_name := NULLIF(trim(COALESCE(NEW.zsm_name, '')), '');

  NEW.area_name := NULL;

  RETURN NEW;
END;
$$;

-- Validate profiles fields (matches profileSchema)
CREATE OR REPLACE FUNCTION public.validate_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  -- Full name required, max 100
  IF trim(COALESCE(NEW.full_name, '')) = '' THEN
    RAISE EXCEPTION 'Full name is required.';
  END IF;
  IF length(trim(NEW.full_name)) > 100 THEN
    RAISE EXCEPTION 'Full name must be under 100 characters.';
  END IF;
  NEW.full_name := trim(NEW.full_name);

  -- Phone: Kenyan format or empty
  IF NEW.phone IS NOT NULL AND trim(NEW.phone) != '' THEN
    NEW.phone := regexp_replace(trim(NEW.phone), '[\s\-]', '', 'g');
    IF NEW.phone !~ '^(\+?254|0)[17]\d{8}$' THEN
      RAISE EXCEPTION 'Invalid Kenyan phone number format.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_profile
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.validate_profile_fields();
