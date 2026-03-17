-- 1. Enforce max 3 projects per field_worker via trigger
CREATE OR REPLACE FUNCTION public.enforce_max_painter_projects()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  project_count integer;
BEGIN
  SELECT count(*) INTO project_count
  FROM public.painter_projects
  WHERE painter_id = NEW.painter_id;

  IF project_count >= 3 THEN
    RAISE EXCEPTION 'Maximum of 3 projects per account. Delete an existing project first.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_max_painter_projects
  BEFORE INSERT ON public.painter_projects
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_max_painter_projects();

-- 2. Enforce only 1 active project at a time via trigger
CREATE OR REPLACE FUNCTION public.enforce_single_active_project()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_active = true THEN
    UPDATE public.painter_projects
    SET is_active = false
    WHERE painter_id = NEW.painter_id
      AND id != NEW.id
      AND is_active = true;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_single_active_project
  BEFORE INSERT OR UPDATE ON public.painter_projects
  FOR EACH ROW
  WHEN (NEW.is_active = true)
  EXECUTE FUNCTION public.enforce_single_active_project();

-- 3. Enforce required fields (name, county) cannot be empty strings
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
  NEW.ward := NULLIF(trim(COALESCE(NEW.ward, '')), '');
  NEW.site_name := NULLIF(trim(COALESCE(NEW.site_name, '')), '');
  NEW.se_name := NULLIF(trim(COALESCE(NEW.se_name, '')), '');
  NEW.zsm_name := NULLIF(trim(COALESCE(NEW.zsm_name, '')), '');
  NEW.area_name := NULL;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_painter_project_fields
  BEFORE INSERT OR UPDATE ON public.painter_projects
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_painter_project_fields();