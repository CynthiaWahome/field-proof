-- Budget entries table for income/expense tracking per project
CREATE TABLE public.budget_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  painter_id uuid NOT NULL,
  painter_project_id uuid NOT NULL REFERENCES public.painter_projects(id) ON DELETE CASCADE,
  entry_type text NOT NULL CHECK (entry_type IN ('income', 'expense')),
  description text NOT NULL,
  amount numeric NOT NULL CHECK (amount > 0),
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.budget_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "FieldWorkers manage own budget entries"
  ON public.budget_entries
  FOR ALL
  TO authenticated
  USING (auth.uid() = painter_id)
  WITH CHECK (auth.uid() = painter_id);

CREATE POLICY "Admins view all budget entries"
  ON public.budget_entries
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Add rate_per_sqft to painter_projects for earnings calculation
ALTER TABLE public.painter_projects ADD COLUMN IF NOT EXISTS rate_per_sqft numeric DEFAULT 0;

-- Validate budget entry fields
CREATE OR REPLACE FUNCTION public.validate_budget_entry()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF trim(NEW.description) = '' THEN
    RAISE EXCEPTION 'Description is required.';
  END IF;
  NEW.description := trim(NEW.description);
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_budget_entry
  BEFORE INSERT OR UPDATE ON public.budget_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_budget_entry();