-- ============================================================================
-- Migration 01: Admin Roles, Strict RLS Policies & Storage Bucket Hardening
-- Safe & Idempotent: Does NOT delete any existing menu or order data.
--
-- IMPORTANT MANUAL STEP AFTER RUNNING THIS MIGRATION:
-- Insert your admin user(s) into public.admin_users using Supabase SQL Editor:
--   INSERT INTO public.admin_users (user_id, email)
--   SELECT id, email FROM auth.users WHERE email = 'your-admin@email.com'
--   ON CONFLICT (user_id) DO NOTHING;
-- Also disable "Allow new users to sign up" in Supabase Auth -> Providers -> Email.
-- ============================================================================

-- 1. Admin allowlist table (prevents arbitrary signed-up users from gaining admin access)
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.admin_users FROM anon, authenticated;
GRANT SELECT ON public.admin_users TO authenticated;

DROP POLICY IF EXISTS "admin_users_select_own" ON public.admin_users;
CREATE POLICY "admin_users_select_own"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 2. Authoritative admin check helper (SECURITY DEFINER with locked search_path)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM public.admin_users au
        WHERE au.user_id = auth.uid()
      )
      OR COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
    );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- 3. Enable RLS on all core tables
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- 4. Drop any legacy/overly permissive policies on core tables cleanly
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('categories', 'menu_items', 'store_settings', 'orders')
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON %I.%I',
      pol.policyname,
      pol.schemaname,
      pol.tablename
    );
  END LOOP;
END $$;

-- 5. Least-privilege table privileges
REVOKE ALL ON public.categories FROM anon, authenticated;
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.categories TO authenticated;

REVOKE ALL ON public.menu_items FROM anon, authenticated;
GRANT SELECT ON public.menu_items TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.menu_items TO authenticated;

REVOKE ALL ON public.store_settings FROM anon, authenticated;
GRANT SELECT ON public.store_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON public.store_settings TO authenticated;

REVOKE ALL ON public.orders FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.orders TO authenticated;

-- 6. Hardened RLS policies
-- Categories: public read, admin-only write
CREATE POLICY "categories_public_read"
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "categories_admin_insert"
  ON public.categories
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "categories_admin_update"
  ON public.categories
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "categories_admin_delete"
  ON public.categories
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Menu items: public read, admin-only write
CREATE POLICY "menu_items_public_read"
  ON public.menu_items
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "menu_items_admin_insert"
  ON public.menu_items
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "menu_items_admin_update"
  ON public.menu_items
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "menu_items_admin_delete"
  ON public.menu_items
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Store settings: public read (delivery_fee, is_accepting_orders), admin-only write
CREATE POLICY "store_settings_public_read"
  ON public.store_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "store_settings_admin_insert"
  ON public.store_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "store_settings_admin_update"
  ON public.store_settings
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Orders: NO anonymous SELECT/INSERT/UPDATE/DELETE.
-- Customer orders MUST go through place_customer_order() RPC.
-- Admin/POS users can read, insert POS orders, and update status/printed_at/rejection_reason.
CREATE POLICY "orders_admin_select"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "orders_admin_insert"
  ON public.orders
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "orders_admin_update"
  ON public.orders
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7. Harden Supabase Storage bucket "menu-images"
UPDATE storage.buckets
SET
  public = true,
  file_size_limit = 5242880, -- 5 MB max
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'menu-images';

-- Remove any old policies specifically targeting menu-images
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND (
        COALESCE(qual, '') ILIKE '%menu-images%'
        OR COALESCE(with_check, '') ILIKE '%menu-images%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "menu_images_public_read"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'menu-images');

CREATE POLICY "menu_images_admin_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'menu-images'
    AND public.is_admin()
    AND name LIKE 'items/%'
    AND name NOT LIKE '%..%'
    AND lower(name) ~ '\.(webp|png|jpe?g)$'
  );

CREATE POLICY "menu_images_admin_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND public.is_admin()
  )
  WITH CHECK (
    bucket_id = 'menu-images'
    AND public.is_admin()
    AND name LIKE 'items/%'
    AND name NOT LIKE '%..%'
  );

CREATE POLICY "menu_images_admin_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND public.is_admin()
    AND name LIKE 'items/%'
    AND name NOT LIKE '%..%'
  );
