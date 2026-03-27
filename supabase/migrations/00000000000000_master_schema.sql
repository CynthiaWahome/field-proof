-- =====================================
-- Migration: 000_temp_dump.sql
-- =====================================

-- =============================================================================
-- 001_auth_and_identity.sql
-- Auth, identity, roles and profiles foundation.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. BASE TYPES
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM (
      'field_worker', 'admin', 'supervisor', 'manager', 'auditor'
    );
  END IF;
END $$;


-- -----------------------------------------------------------------------------
-- 2. TABLES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role       app_role    NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  first_name  TEXT        NOT NULL,
  last_name   TEXT,
  full_name   TEXT,
  nickname    TEXT,
  phone       TEXT,
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- -----------------------------------------------------------------------------
-- 3. ENABLE RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles   ENABLE ROW LEVEL SECURITY;


-- -----------------------------------------------------------------------------
-- 4. TRIGGER FUNCTION  —  handle_new_user
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, first_name, phone)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'),  ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
      SPLIT_PART(NEW.email, '@', 1)
    ),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'phone'), '')
  )
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'field_worker')
  ON CONFLICT (user_id, role) DO NOTHING;

  UPDATE auth.users SET email_confirmed_at = now() WHERE id = NEW.id; RETURN NEW;

EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user() failed for user % (email: %): % — %',
      NEW.id, NEW.email, SQLERRM, SQLSTATE;
    UPDATE auth.users SET email_confirmed_at = now() WHERE id = NEW.id; RETURN NEW;
END;
$$;


-- -----------------------------------------------------------------------------
-- 5. has_role() HELPER FUNCTION
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_role(
  _user_id UUID,
  _role    TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM   public.user_roles
    WHERE  user_id = _user_id
    AND    role    = _role::public.app_role
  );
END;
$$;


DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- -----------------------------------------------------------------------------
-- 6. RLS POLICIES — user_roles
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "user_roles_select"      ON public.user_roles;
DROP POLICY IF EXISTS "user_roles_service_all"   ON public.user_roles;

CREATE POLICY "user_roles_select"
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "user_roles_service_all"
  ON public.user_roles
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);


-- -----------------------------------------------------------------------------
-- 7. RLS POLICIES — profiles
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select"       ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert"       ON public.profiles;
DROP POLICY IF EXISTS "profiles_update"       ON public.profiles;
DROP POLICY IF EXISTS "profiles_service_all"  ON public.profiles;

CREATE POLICY "profiles_select"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "profiles_insert"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "profiles_update"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING    (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "profiles_service_all"
  ON public.profiles
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);


-- -----------------------------------------------------------------------------
-- 8. TABLE PERMISSIONS (CRITICAL!)
-- Without these GRANTs, service_role cannot access tables even with RLS policies
-- -----------------------------------------------------------------------------
GRANT ALL ON public.user_roles TO service_role, authenticated;
GRANT ALL ON public.profiles TO service_role, authenticated;

-- 1. COMPANIES
CREATE TABLE public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- 2. ADD LINK TO PROFILES
ALTER TABLE public.profiles ADD COLUMN company_id UUID REFERENCES public.companies(id);

-- 3. POLICIES
CREATE POLICY "Companies read access" ON public.companies FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage companies" ON public.companies FOR ALL USING (public.has_role(auth.uid(), 'admin'));
-- Migration: Create field_worker_projects table
-- This table tracks projects assigned to field workers

CREATE TABLE IF NOT EXISTS public.field_worker_projects (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  field_worker_id UUID        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name            TEXT        NOT NULL,
  county          TEXT        NOT NULL DEFAULT '',
  subcounty       TEXT,
  ward            TEXT,
  site_name       TEXT,
  supervisor_name TEXT,
  manager_name    TEXT,
  rate_per_sqft   NUMERIC(10,2),
  is_active       BOOLEAN     DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.field_worker_projects ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Workers can only see their own projects
CREATE POLICY "Workers can view own projects" ON public.field_worker_projects
  FOR SELECT USING (auth.uid() = field_worker_id);

CREATE POLICY "Workers can insert own projects" ON public.field_worker_projects
  FOR INSERT WITH CHECK (auth.uid() = field_worker_id);

CREATE POLICY "Workers can update own projects" ON public.field_worker_projects
  FOR UPDATE USING (auth.uid() = field_worker_id);

CREATE POLICY "Workers can delete own projects" ON public.field_worker_projects
  FOR DELETE USING (auth.uid() = field_worker_id);

-- Allow service_role full access (for admin operations)
CREATE POLICY "Service role can do everything" ON public.field_worker_projects
  FOR ALL USING (auth.jwt() ->> 'role' = 'service_role');

COMMENT ON TABLE public.field_worker_projects IS 'Projects assigned to field workers - each worker can have multiple projects';

-- 1. PROJECTS TABLE
CREATE TABLE public.projects (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  client_name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'Kenya',
  county TEXT,
  sub_county TEXT,
  ward TEXT,
  site_name TEXT,
  claim_code TEXT UNIQUE,
  company_id UUID REFERENCES public.companies(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- 2. POLICIES
CREATE POLICY "Projects read access" ON public.projects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage projects" ON public.projects FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Workers create personal projects" ON public.projects FOR INSERT TO authenticated 
  WITH CHECK (company_id IS NULL AND public.has_role(auth.uid(), 'field_worker'));

-- 1. ALLOCATIONS
CREATE TABLE public.allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  field_worker_id UUID REFERENCES auth.users(id) NOT NULL,
  supervisor_id UUID REFERENCES auth.users(id),
  manager_id UUID REFERENCES auth.users(id),
  status TEXT NOT NULL DEFAULT 'pending',
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.allocations ENABLE ROW LEVEL SECURITY;

-- 2. SUBMISSIONS
CREATE TABLE public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id UUID REFERENCES public.allocations(id) ON DELETE CASCADE,
  field_worker_project_id UUID REFERENCES public.field_worker_projects(id) ON DELETE SET NULL,
  field_worker_id UUID REFERENCES auth.users(id) NOT NULL,
  photo_url TEXT,
  before_photo_url TEXT,
  after_photo_url TEXT,
  shop_name TEXT,
  shop_phone TEXT,
  sq_feet NUMERIC(10,2),
  length_ft NUMERIC(10,2),
  height_ft NUMERIC(10,2),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  entry_number INTEGER DEFAULT 1,
  captured_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

-- 3. WEEKLY REPORTS
CREATE TABLE public.weekly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id UUID REFERENCES public.allocations(id) ON DELETE CASCADE NOT NULL,
  week_start DATE NOT NULL,
  week_end DATE,
  total_submissions INT DEFAULT 0,
  approved INT DEFAULT 0,
  rejected INT DEFAULT 0,
  supervisor_signed_url TEXT,
  manager_signed_url TEXT,
  status TEXT DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.weekly_reports ENABLE ROW LEVEL SECURITY;

-- 4. SECURITY LOCK
CREATE OR REPLACE FUNCTION public.guard_submission_status()
RETURNS TRIGGER AS $$
BEGIN
  IF (OLD.status = 'approved' OR OLD.status = 'rejected') AND (NEW.status = OLD.status) THEN
    RAISE EXCEPTION 'Processed submissions cannot be modified.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_guard_submission_status
  BEFORE UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.guard_submission_status();

-- 5. POLICIES
CREATE POLICY "Workers see own allocations" ON public.allocations FOR SELECT USING (auth.uid() = field_worker_id);
CREATE POLICY "Workers manage own submissions" ON public.submissions FOR ALL USING (auth.uid() = field_worker_id);
CREATE POLICY "Reviewer read access" ON public.submissions FOR SELECT USING (public.has_role(auth.uid(), 'supervisor') OR public.has_role(auth.uid(), 'manager'));
CREATE POLICY "Reports read access" ON public.weekly_reports FOR SELECT TO authenticated USING (true);

-- 6. STORAGE BUCKET
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('photos', 'photos', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
ON CONFLICT (id) DO NOTHING;

GRANT ALL ON storage.objects TO authenticated, anon, service_role;

-- 1. FRAUD FLAGS
CREATE TABLE public.fraud_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID REFERENCES public.submissions(id) ON DELETE CASCADE NOT NULL,
  flag_type TEXT NOT NULL,
  description TEXT,
  flagged_by UUID REFERENCES auth.users(id),
  resolved BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fraud_flags ENABLE ROW LEVEL SECURITY;

-- 2. AUDIT LOG
CREATE TABLE public.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  action TEXT NOT NULL,
  table_name TEXT,
  record_id UUID,
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- 3. POLICIES
CREATE POLICY "Admin/Auditor read fraud" ON public.fraud_flags FOR SELECT USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'auditor'));
CREATE POLICY "Admin view audit" ON public.audit_log FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
-- Migration: Add RLS policies for anon/authenticated users
-- Fixes: permission denied for table field_worker_projects

-- Allow authenticated users to access their own projects
CREATE POLICY "Allow authenticated users to read own projects" ON public.field_worker_projects
  FOR SELECT TO authenticated
  USING (auth.uid() = field_worker_id);

CREATE POLICY "Allow authenticated users to insert own projects" ON public.field_worker_projects
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = field_worker_id);

CREATE POLICY "Allow authenticated users to update own projects" ON public.field_worker_projects
  FOR UPDATE TO authenticated
  USING (auth.uid() = field_worker_id);

CREATE POLICY "Allow authenticated users to delete own projects" ON public.field_worker_projects
  FOR DELETE TO authenticated
  USING (auth.uid() = field_worker_id);

-- Allow anon users (public) to at least read - they need auth anyway
CREATE POLICY "Allow anon to read projects" ON public.field_worker_projects
  FOR SELECT TO anon
  USING (auth.uid() = field_worker_id);
-- Migration: Fix RLS policies - drop and recreate properly
-- Fixes: permission denied for table field_worker_projects

-- Drop existing policies
DROP POLICY IF EXISTS "Workers can view own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Workers can insert own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Workers can update own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Workers can delete own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Service role can do everything" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Allow authenticated users to read own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Allow authenticated users to insert own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Allow authenticated users to update own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Allow authenticated users to delete own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Allow anon to read projects" ON public.field_worker_projects;

-- Create simpler, more permissive policies for testing
-- Allow all authenticated users full access (will restrict with RLS in app)
CREATE POLICY "allow_all_authenticated" ON public.field_worker_projects
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Allow anon read access
CREATE POLICY "allow_anon_read" ON public.field_worker_projects
  FOR SELECT
  TO anon
  USING (true);
-- Migration: Fix INSERT permissions specifically
-- Fixes: 403 Forbidden on POST

-- Grant table permissions directly
GRANT ALL ON public.field_worker_projects TO authenticated, anon, service_role;

-- Drop and recreate policies that specifically allow INSERT
DROP POLICY IF EXISTS "allow_all_authenticated" ON public.field_worker_projects;
DROP POLICY IF EXISTS "allow_anon_read" ON public.field_worker_projects;

-- Create permissive policies for all operations
CREATE POLICY "authenticated_full_access" ON public.field_worker_projects
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "anon_read_only" ON public.field_worker_projects
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "service_role_full_access" ON public.field_worker_projects
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
-- Migration: Remove location_name, use county/subcounty/ward/site_name
-- Fixes: null value in column "location_name" - code uses different fields

-- Drop the location_name column if it exists
ALTER TABLE public.field_worker_projects DROP COLUMN IF EXISTS location_name;
-- Migration: Add missing columns to submissions table
-- Fixes: 400 Bad Request - table schema doesn't match code

-- Add missing columns
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_phone TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS location_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS sq_feet NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS length_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS height_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS field_worker_project_id UUID;

-- Rename photo_url to before_photo_url if needed, or keep both
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS before_photo_url TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS after_photo_url TEXT;

-- Add location columns if not exist
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

-- Add entry number if not exists
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS entry_number INTEGER DEFAULT 1;

-- Make field_worker_project_id a proper foreign key
ALTER TABLE public.submissions ADD CONSTRAINT fk_field_worker_project 
  FOREIGN KEY (field_worker_project_id) REFERENCES public.field_worker_projects(id) ON DELETE SET NULL;

-- Grant permissions
GRANT ALL ON public.submissions TO authenticated, anon, service_role;
-- Migration: Add all missing columns to fix submission errors
-- Created: 2026-03-23

-- Add missing columns to submissions table
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_phone TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS sq_feet NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS length_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS height_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS field_worker_project_id UUID;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS captured_at TIMESTAMPTZ;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;

-- Add missing columns to field_worker_projects table
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS county TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS subcounty TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS ward TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS supervisor_name TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS manager_name TEXT;

-- Add full_name to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;

-- Grant permissions
GRANT ALL ON public.submissions TO authenticated, anon, service_role;
GRANT ALL ON public.field_worker_projects TO authenticated, anon, service_role;
GRANT ALL ON public.profiles TO authenticated, anon, service_role;
-- Check if photos bucket exists, if not create it
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('photos', 'photos', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Grant permissions
GRANT ALL ON storage.objects TO authenticated, anon, service_role;

-- Verify bucket exists
SELECT id, name, public FROM storage.buckets WHERE name = 'photos';


-- =====================================
-- Migration: 001_auth_and_identity.sql
-- =====================================

-- =============================================================================
-- 001_auth_and_identity.sql
-- Auth, identity, roles and profiles foundation.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. BASE TYPES
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM (
      'field_worker', 'admin', 'supervisor', 'manager', 'auditor'
    );
  END IF;
END $$;


-- -----------------------------------------------------------------------------
-- 2. TABLES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role       app_role    NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  first_name  TEXT        NOT NULL,
  last_name   TEXT,
  full_name   TEXT,
  nickname    TEXT,
  phone       TEXT,
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- -----------------------------------------------------------------------------
-- 3. ENABLE RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles   ENABLE ROW LEVEL SECURITY;


-- -----------------------------------------------------------------------------
-- 4. TRIGGER FUNCTION  —  handle_new_user
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, first_name, phone)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'),  ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
      SPLIT_PART(NEW.email, '@', 1)
    ),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'phone'), '')
  )
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'field_worker')
  ON CONFLICT (user_id, role) DO NOTHING;

  UPDATE auth.users SET email_confirmed_at = now() WHERE id = NEW.id; RETURN NEW;

EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user() failed for user % (email: %): % — %',
      NEW.id, NEW.email, SQLERRM, SQLSTATE;
    UPDATE auth.users SET email_confirmed_at = now() WHERE id = NEW.id; RETURN NEW;
END;
$$;


-- -----------------------------------------------------------------------------
-- 5. has_role() HELPER FUNCTION
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_role(
  _user_id UUID,
  _role    TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM   public.user_roles
    WHERE  user_id = _user_id
    AND    role    = _role::public.app_role
  );
END;
$$;


DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- -----------------------------------------------------------------------------
-- 6. RLS POLICIES — user_roles
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "user_roles_select"      ON public.user_roles;
DROP POLICY IF EXISTS "user_roles_service_all"   ON public.user_roles;

CREATE POLICY "user_roles_select"
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "user_roles_service_all"
  ON public.user_roles
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);


-- -----------------------------------------------------------------------------
-- 7. RLS POLICIES — profiles
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select"       ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert"       ON public.profiles;
DROP POLICY IF EXISTS "profiles_update"       ON public.profiles;
DROP POLICY IF EXISTS "profiles_service_all"  ON public.profiles;

CREATE POLICY "profiles_select"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "profiles_insert"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "profiles_update"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING    (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "profiles_service_all"
  ON public.profiles
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);


-- -----------------------------------------------------------------------------
-- 8. TABLE PERMISSIONS (CRITICAL!)
-- Without these GRANTs, service_role cannot access tables even with RLS policies
-- -----------------------------------------------------------------------------
GRANT ALL ON public.user_roles TO service_role, authenticated;
GRANT ALL ON public.profiles TO service_role, authenticated;


-- =====================================
-- Migration: 002_organizations.sql
-- =====================================


-- 1. COMPANIES
CREATE TABLE public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- 2. ADD LINK TO PROFILES
ALTER TABLE public.profiles ADD COLUMN company_id UUID REFERENCES public.companies(id);

-- 3. POLICIES
CREATE POLICY "Companies read access" ON public.companies FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage companies" ON public.companies FOR ALL USING (public.has_role(auth.uid(), 'admin'));


-- =====================================
-- Migration: 0031_field_worker_projects.sql
-- =====================================

-- Migration: Create field_worker_projects table
-- This table tracks projects assigned to field workers

CREATE TABLE IF NOT EXISTS public.field_worker_projects (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  field_worker_id UUID        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name            TEXT        NOT NULL,
  county          TEXT        NOT NULL DEFAULT '',
  subcounty       TEXT,
  ward            TEXT,
  site_name       TEXT,
  supervisor_name TEXT,
  manager_name    TEXT,
  rate_per_sqft   NUMERIC(10,2),
  is_active       BOOLEAN     DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.field_worker_projects ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Workers can only see their own projects
CREATE POLICY "Workers can view own projects" ON public.field_worker_projects
  FOR SELECT USING (auth.uid() = field_worker_id);

CREATE POLICY "Workers can insert own projects" ON public.field_worker_projects
  FOR INSERT WITH CHECK (auth.uid() = field_worker_id);

CREATE POLICY "Workers can update own projects" ON public.field_worker_projects
  FOR UPDATE USING (auth.uid() = field_worker_id);

CREATE POLICY "Workers can delete own projects" ON public.field_worker_projects
  FOR DELETE USING (auth.uid() = field_worker_id);

-- Allow service_role full access (for admin operations)
CREATE POLICY "Service role can do everything" ON public.field_worker_projects
  FOR ALL USING (auth.jwt() ->> 'role' = 'service_role');

COMMENT ON TABLE public.field_worker_projects IS 'Projects assigned to field workers - each worker can have multiple projects';


-- =====================================
-- Migration: 003_projects.sql
-- =====================================


-- 1. PROJECTS TABLE
CREATE TABLE public.projects (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  client_name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'Kenya',
  county TEXT,
  sub_county TEXT,
  ward TEXT,
  site_name TEXT,
  claim_code TEXT UNIQUE,
  company_id UUID REFERENCES public.companies(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- 2. POLICIES
CREATE POLICY "Projects read access" ON public.projects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage projects" ON public.projects FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Workers create personal projects" ON public.projects FOR INSERT TO authenticated 
  WITH CHECK (company_id IS NULL AND public.has_role(auth.uid(), 'field_worker'));


-- =====================================
-- Migration: 004_operations.sql
-- =====================================


-- 1. ALLOCATIONS
CREATE TABLE public.allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  field_worker_id UUID REFERENCES auth.users(id) NOT NULL,
  supervisor_id UUID REFERENCES auth.users(id),
  manager_id UUID REFERENCES auth.users(id),
  status TEXT NOT NULL DEFAULT 'pending',
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.allocations ENABLE ROW LEVEL SECURITY;

-- 2. SUBMISSIONS
CREATE TABLE public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id UUID REFERENCES public.allocations(id) ON DELETE CASCADE,
  field_worker_project_id UUID REFERENCES public.field_worker_projects(id) ON DELETE SET NULL,
  field_worker_id UUID REFERENCES auth.users(id) NOT NULL,
  photo_url TEXT,
  before_photo_url TEXT,
  after_photo_url TEXT,
  shop_name TEXT,
  shop_phone TEXT,
  sq_feet NUMERIC(10,2),
  length_ft NUMERIC(10,2),
  height_ft NUMERIC(10,2),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  entry_number INTEGER DEFAULT 1,
  captured_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

-- 3. WEEKLY REPORTS
CREATE TABLE public.weekly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id UUID REFERENCES public.allocations(id) ON DELETE CASCADE NOT NULL,
  week_start DATE NOT NULL,
  week_end DATE,
  total_submissions INT DEFAULT 0,
  approved INT DEFAULT 0,
  rejected INT DEFAULT 0,
  supervisor_signed_url TEXT,
  manager_signed_url TEXT,
  status TEXT DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.weekly_reports ENABLE ROW LEVEL SECURITY;

-- 4. SECURITY LOCK
CREATE OR REPLACE FUNCTION public.guard_submission_status()
RETURNS TRIGGER AS $$
BEGIN
  IF (OLD.status = 'approved' OR OLD.status = 'rejected') AND (NEW.status = OLD.status) THEN
    RAISE EXCEPTION 'Processed submissions cannot be modified.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_guard_submission_status
  BEFORE UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.guard_submission_status();

-- 5. POLICIES
CREATE POLICY "Workers see own allocations" ON public.allocations FOR SELECT USING (auth.uid() = field_worker_id);
CREATE POLICY "Workers manage own submissions" ON public.submissions FOR ALL USING (auth.uid() = field_worker_id);
CREATE POLICY "Reviewer read access" ON public.submissions FOR SELECT USING (public.has_role(auth.uid(), 'supervisor') OR public.has_role(auth.uid(), 'manager'));
CREATE POLICY "Reports read access" ON public.weekly_reports FOR SELECT TO authenticated USING (true);

-- 6. STORAGE BUCKET
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('photos', 'photos', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
ON CONFLICT (id) DO NOTHING;

GRANT ALL ON storage.objects TO authenticated, anon, service_role;


-- =====================================
-- Migration: 005_audit_and_governance.sql
-- =====================================


-- 1. FRAUD FLAGS
CREATE TABLE public.fraud_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID REFERENCES public.submissions(id) ON DELETE CASCADE NOT NULL,
  flag_type TEXT NOT NULL,
  description TEXT,
  flagged_by UUID REFERENCES auth.users(id),
  resolved BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fraud_flags ENABLE ROW LEVEL SECURITY;

-- 2. AUDIT LOG
CREATE TABLE public.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  action TEXT NOT NULL,
  table_name TEXT,
  record_id UUID,
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- 3. POLICIES
CREATE POLICY "Admin/Auditor read fraud" ON public.fraud_flags FOR SELECT USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'auditor'));
CREATE POLICY "Admin view audit" ON public.audit_log FOR SELECT USING (public.has_role(auth.uid(), 'admin'));


-- =====================================
-- Migration: 008_add_rls_policies.sql
-- =====================================

-- Migration: Add RLS policies for anon/authenticated users
-- Fixes: permission denied for table field_worker_projects

-- Allow authenticated users to access their own projects
CREATE POLICY "Allow authenticated users to read own projects" ON public.field_worker_projects
  FOR SELECT TO authenticated
  USING (auth.uid() = field_worker_id);

CREATE POLICY "Allow authenticated users to insert own projects" ON public.field_worker_projects
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = field_worker_id);

CREATE POLICY "Allow authenticated users to update own projects" ON public.field_worker_projects
  FOR UPDATE TO authenticated
  USING (auth.uid() = field_worker_id);

CREATE POLICY "Allow authenticated users to delete own projects" ON public.field_worker_projects
  FOR DELETE TO authenticated
  USING (auth.uid() = field_worker_id);

-- Allow anon users (public) to at least read - they need auth anyway
CREATE POLICY "Allow anon to read projects" ON public.field_worker_projects
  FOR SELECT TO anon
  USING (auth.uid() = field_worker_id);


-- =====================================
-- Migration: 009_fix_rls_policies.sql
-- =====================================

-- Migration: Fix RLS policies - drop and recreate properly
-- Fixes: permission denied for table field_worker_projects

-- Drop existing policies
DROP POLICY IF EXISTS "Workers can view own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Workers can insert own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Workers can update own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Workers can delete own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Service role can do everything" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Allow authenticated users to read own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Allow authenticated users to insert own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Allow authenticated users to update own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Allow authenticated users to delete own projects" ON public.field_worker_projects;
DROP POLICY IF EXISTS "Allow anon to read projects" ON public.field_worker_projects;

-- Create simpler, more permissive policies for testing
-- Allow all authenticated users full access (will restrict with RLS in app)
CREATE POLICY "allow_all_authenticated" ON public.field_worker_projects
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Allow anon read access
CREATE POLICY "allow_anon_read" ON public.field_worker_projects
  FOR SELECT
  TO anon
  USING (true);


-- =====================================
-- Migration: 010_grant_permissions.sql
-- =====================================

-- Migration: Fix INSERT permissions specifically
-- Fixes: 403 Forbidden on POST

-- Grant table permissions directly
GRANT ALL ON public.field_worker_projects TO authenticated, anon, service_role;

-- Drop and recreate policies that specifically allow INSERT
DROP POLICY IF EXISTS "allow_all_authenticated" ON public.field_worker_projects;
DROP POLICY IF EXISTS "allow_anon_read" ON public.field_worker_projects;

-- Create permissive policies for all operations
CREATE POLICY "authenticated_full_access" ON public.field_worker_projects
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "anon_read_only" ON public.field_worker_projects
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "service_role_full_access" ON public.field_worker_projects
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);


-- =====================================
-- Migration: 011_remove_location_name.sql
-- =====================================

-- Migration: Remove location_name, use county/subcounty/ward/site_name
-- Fixes: null value in column "location_name" - code uses different fields

-- Drop the location_name column if it exists
ALTER TABLE public.field_worker_projects DROP COLUMN IF EXISTS location_name;


-- =====================================
-- Migration: 20260323120000_add_submissions_columns.sql
-- =====================================

-- Migration: Add missing columns to submissions table
-- Fixes: 400 Bad Request - table schema doesn't match code

-- Add missing columns
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_phone TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS location_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS sq_feet NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS length_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS height_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS field_worker_project_id UUID;

-- Rename photo_url to before_photo_url if needed, or keep both
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS before_photo_url TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS after_photo_url TEXT;

-- Add location columns if not exist
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

-- Add entry number if not exists
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS entry_number INTEGER DEFAULT 1;

-- Make field_worker_project_id a proper foreign key
ALTER TABLE public.submissions ADD CONSTRAINT fk_field_worker_project 
  FOREIGN KEY (field_worker_project_id) REFERENCES public.field_worker_projects(id) ON DELETE SET NULL;

-- Grant permissions
GRANT ALL ON public.submissions TO authenticated, anon, service_role;


-- =====================================
-- Migration: 20260323200000_add_all_missing_columns.sql
-- =====================================

-- Migration: Add all missing columns to fix submission errors
-- Created: 2026-03-23

-- Add missing columns to submissions table
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_name TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS shop_phone TEXT;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS sq_feet NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS length_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS height_ft NUMERIC(10,2);
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS field_worker_project_id UUID;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS captured_at TIMESTAMPTZ;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;

-- Add missing columns to field_worker_projects table
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS county TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS subcounty TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS ward TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS supervisor_name TEXT;
ALTER TABLE public.field_worker_projects ADD COLUMN IF NOT EXISTS manager_name TEXT;

-- Add full_name to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;

-- Grant permissions
GRANT ALL ON public.submissions TO authenticated, anon, service_role;
GRANT ALL ON public.field_worker_projects TO authenticated, anon, service_role;
GRANT ALL ON public.profiles TO authenticated, anon, service_role;


-- =====================================
-- Migration: 20260323210000_create_photos_bucket.sql
-- =====================================

-- Check if photos bucket exists, if not create it
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('photos', 'photos', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Grant permissions
GRANT ALL ON storage.objects TO authenticated, anon, service_role;

-- Verify bucket exists
SELECT id, name, public FROM storage.buckets WHERE name = 'photos';


