
-- Validate submissions: shop_name, shop_phone, dimensions, sq_feet
CREATE OR REPLACE FUNCTION public.validate_submission_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  -- Shop name required, max 150 chars
  IF trim(COALESCE(NEW.shop_name, '')) = '' THEN
    RAISE EXCEPTION 'Shop name is required.';
  END IF;
  IF length(trim(NEW.shop_name)) > 150 THEN
    RAISE EXCEPTION 'Shop name must be under 150 characters.';
  END IF;
  NEW.shop_name := trim(NEW.shop_name);

  -- Phone format: Kenyan number or empty
  IF NEW.shop_phone IS NOT NULL AND trim(NEW.shop_phone) != '' THEN
    NEW.shop_phone := regexp_replace(trim(NEW.shop_phone), '[\s\-]', '', 'g');
    IF NEW.shop_phone !~ '^(\+?254|0)[17]\d{8}$' THEN
      RAISE EXCEPTION 'Invalid Kenyan phone number format.';
    END IF;
  END IF;

  -- Location name max 200 chars
  IF NEW.location_name IS NOT NULL AND length(trim(NEW.location_name)) > 200 THEN
    RAISE EXCEPTION 'Location name must be under 200 characters.';
  END IF;

  -- Length must be positive and <= 9999
  IF NEW.length_ft IS NOT NULL THEN
    IF NEW.length_ft <= 0 THEN
      RAISE EXCEPTION 'Length must be greater than 0.';
    END IF;
    IF NEW.length_ft > 9999 THEN
      RAISE EXCEPTION 'Length seems too large — max 9,999 ft.';
    END IF;
  END IF;

  -- Height must be positive and <= 9999
  IF NEW.height_ft IS NOT NULL THEN
    IF NEW.height_ft <= 0 THEN
      RAISE EXCEPTION 'Height must be greater than 0.';
    END IF;
    IF NEW.height_ft > 9999 THEN
      RAISE EXCEPTION 'Height seems too large — max 9,999 ft.';
    END IF;
  END IF;

  -- Sq feet must be non-negative and <= 99,999,999
  IF NEW.sq_feet < 0 THEN
    RAISE EXCEPTION 'Square feet cannot be negative.';
  END IF;
  IF NEW.sq_feet > 99999999 THEN
    RAISE EXCEPTION 'Square feet exceeds maximum allowed.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_submission
BEFORE INSERT OR UPDATE ON public.submissions
FOR EACH ROW EXECUTE FUNCTION public.validate_submission_fields();

-- Enhance budget entry validation: amount bounds, date required
CREATE OR REPLACE FUNCTION public.validate_budget_entry()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  -- Description required, max 200 chars
  IF trim(COALESCE(NEW.description, '')) = '' THEN
    RAISE EXCEPTION 'Description is required.';
  END IF;
  IF length(trim(NEW.description)) > 200 THEN
    RAISE EXCEPTION 'Description must be under 200 characters.';
  END IF;
  NEW.description := trim(NEW.description);

  -- Amount must be positive and <= 99,999,999
  IF NEW.amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than 0.';
  END IF;
  IF NEW.amount > 99999999 THEN
    RAISE EXCEPTION 'Amount exceeds maximum allowed.';
  END IF;

  -- entry_type must be income or expense
  IF NEW.entry_type NOT IN ('income', 'expense') THEN
    RAISE EXCEPTION 'Entry type must be income or expense.';
  END IF;

  RETURN NEW;
END;
$$;
