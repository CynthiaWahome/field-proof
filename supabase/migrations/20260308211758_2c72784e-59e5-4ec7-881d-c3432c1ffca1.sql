-- Delete a field_worker project and all linked submissions in one secure operation
CREATE OR REPLACE FUNCTION public.delete_project_with_submissions(_project_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid;
BEGIN
  _uid := auth.uid();

  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.painter_projects p
    WHERE p.id = _project_id
      AND p.painter_id = _uid
  ) THEN
    RAISE EXCEPTION 'Project not found or access denied';
  END IF;

  DELETE FROM public.submissions
  WHERE painter_project_id = _project_id
    AND painter_id = _uid;

  DELETE FROM public.painter_projects
  WHERE id = _project_id
    AND painter_id = _uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_project_with_submissions(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_project_with_submissions(uuid) TO authenticated;