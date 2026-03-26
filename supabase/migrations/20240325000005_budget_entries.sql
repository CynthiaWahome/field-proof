-- 1. BUDGET ENTRIES TABLE
CREATE TABLE IF NOT EXISTS public.budget_entries (
  id                      UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  field_worker_project_id UUID        REFERENCES public.field_worker_projects(id) ON DELETE CASCADE,
  field_worker_id         UUID        REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_type              TEXT        NOT NULL CHECK (entry_type IN ('income', 'expense')),
  amount                  NUMERIC     NOT NULL DEFAULT 0,
  description             TEXT,
  entry_date              TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. ENABLE RLS
ALTER TABLE public.budget_entries ENABLE ROW LEVEL SECURITY;

-- 3. RLS POLICIES
CREATE POLICY "Users can view their own project budgets"
  ON public.budget_entries FOR SELECT
  TO authenticated
  USING (field_worker_id = auth.uid());

CREATE POLICY "Users can insert their own project budgets"
  ON public.budget_entries FOR INSERT
  TO authenticated
  WITH CHECK (field_worker_id = auth.uid());

-- 4. INDEXES
CREATE INDEX IF NOT EXISTS idx_budget_entries_project ON public.budget_entries(field_worker_project_id);
CREATE INDEX IF NOT EXISTS idx_budget_entries_worker  ON public.budget_entries(field_worker_id);

-- 5. FORGOT PASSWORD HELPER (phone lookup)
CREATE OR REPLACE FUNCTION public.find_account_by_phone(_phone TEXT)
RETURNS TABLE (masked_email TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    CASE 
      WHEN p.phone IS NOT NULL THEN 
        SUBSTRING(u.email FROM 1 FOR 2) || '***' || SUBSTRING(u.email FROM POSITION('@' IN u.email))
      ELSE NULL 
    END as masked_email
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.user_id
  WHERE p.phone = _phone;
END;
$$;

REVOKE ALL ON FUNCTION public.find_account_by_phone(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_account_by_phone(TEXT) TO authenticated;

-- 6. PERMISSIONS
GRANT ALL ON public.budget_entries TO service_role, authenticated;
