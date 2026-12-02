-- Pre-Phase 8 QA Fix: Switch guard_* trigger functions to SECURITY INVOKER,
-- tighten RLS WITH CHECK policies, and revoke direct column updates on privileged fields.
-- Additive migration; does not modify 202612010001..202612030001.

-- 1. Recreate all 4 guard_* trigger functions as SECURITY INVOKER
-- Inside SECURITY INVOKER, current_user reflects the actual calling PostgreSQL role
-- ('authenticated', 'anon', 'service_role', 'postgres') instead of the function owner.

CREATE OR REPLACE FUNCTION public.guard_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin()
    AND COALESCE(auth.role(), '') <> 'service_role'
    AND current_user NOT IN ('postgres', 'supabase_admin') THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Forbidden: cannot modify role' USING ERRCODE = '42501';
    END IF;
    IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      RAISE EXCEPTION 'Forbidden: cannot modify suspension status' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_provider_verification_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin()
    AND COALESCE(auth.role(), '') <> 'service_role'
    AND current_user NOT IN ('postgres', 'supabase_admin') THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status AND NEW.verification_status <> 'pending' THEN
      RAISE EXCEPTION 'Forbidden: only administrators can approve, reject, or suspend providers' USING ERRCODE = '42501';
    END IF;
    IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      RAISE EXCEPTION 'Forbidden: only administrators can modify provider suspension' USING ERRCODE = '42501';
    END IF;
    IF NEW.verified_by IS DISTINCT FROM OLD.verified_by OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
      RAISE EXCEPTION 'Forbidden: cannot modify verification metadata' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_shop_verification_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin()
    AND COALESCE(auth.role(), '') <> 'service_role'
    AND current_user NOT IN ('postgres', 'supabase_admin') THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
      RAISE EXCEPTION 'Forbidden: only administrators can modify shop verification status' USING ERRCODE = '42501';
    END IF;
    IF NEW.verified_by IS DISTINCT FROM OLD.verified_by OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
      RAISE EXCEPTION 'Forbidden: cannot modify shop verification metadata' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_vehicle_moderation_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin()
    AND COALESCE(auth.role(), '') <> 'service_role'
    AND current_user NOT IN ('postgres', 'supabase_admin') THEN
    IF NEW.is_moderated_disabled IS DISTINCT FROM OLD.is_moderated_disabled THEN
      RAISE EXCEPTION 'Forbidden: only administrators can moderate vehicles' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 2. Tighten RLS WITH CHECK policies as defense-in-depth
DROP POLICY IF EXISTS profiles_update_own_or_admin ON public.profiles;
CREATE POLICY profiles_update_own_or_admin ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (
      id = auth.uid()
      AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
      AND is_suspended = (SELECT p.is_suspended FROM public.profiles p WHERE p.id = auth.uid())
    )
  );

DROP POLICY IF EXISTS rental_shops_update_own_or_admin ON public.rental_shops;
CREATE POLICY rental_shops_update_own_or_admin ON public.rental_shops
  FOR UPDATE USING (
    (provider_id = public.current_provider_id() AND public.is_not_suspended())
    OR public.is_admin()
  )
  WITH CHECK (
    public.is_admin()
    OR (
      provider_id = public.current_provider_id()
      AND verification_status = (
        SELECT s.verification_status FROM public.rental_shops s WHERE s.id = rental_shops.id
      )
    )
  );

DROP POLICY IF EXISTS vehicles_update_own_or_admin ON public.vehicles;
CREATE POLICY vehicles_update_own_or_admin ON public.vehicles
  FOR UPDATE USING (
    (provider_id = public.current_provider_id() AND public.is_not_suspended())
    OR public.is_admin()
  )
  WITH CHECK (
    public.is_admin()
    OR (
      provider_id = public.current_provider_id()
      AND is_moderated_disabled = (
        SELECT v.is_moderated_disabled FROM public.vehicles v WHERE v.id = vehicles.id
      )
    )
  );

-- 3. Column-level REVOKE UPDATE from authenticated for privileged fields
-- Safe because all admin mutations in src/app/api/admin/** use createSupabaseAdminClient() (service_role).
REVOKE UPDATE (role, is_suspended) ON public.profiles FROM authenticated;
REVOKE UPDATE (verified_by, verified_at, is_suspended) ON public.providers FROM authenticated;
REVOKE UPDATE (verification_status, verified_by, verified_at) ON public.rental_shops FROM authenticated;
REVOKE UPDATE (is_moderated_disabled) ON public.vehicles FROM authenticated;
