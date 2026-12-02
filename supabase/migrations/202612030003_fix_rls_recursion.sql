-- Fix 42P17 infinite recursion in RLS WITH CHECK policies by using
-- SECURITY DEFINER read-only helpers instead of self-referencing subqueries.

CREATE OR REPLACE FUNCTION public.get_profile_privileged_state(p_user_id UUID)
RETURNS TABLE (role public.user_role, is_suspended BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.role, p.is_suspended FROM public.profiles p WHERE p.id = p_user_id;
$$;

CREATE OR REPLACE FUNCTION public.get_shop_verification_status(p_shop_id UUID)
RETURNS public.verification_status
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.verification_status FROM public.rental_shops s WHERE s.id = p_shop_id;
$$;

CREATE OR REPLACE FUNCTION public.get_vehicle_moderated_disabled(p_vehicle_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT v.is_moderated_disabled FROM public.vehicles v WHERE v.id = p_vehicle_id;
$$;

DROP POLICY IF EXISTS profiles_update_own_or_admin ON public.profiles;
CREATE POLICY profiles_update_own_or_admin ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (
      id = auth.uid()
      AND role = (SELECT g.role FROM public.get_profile_privileged_state(auth.uid()) g)
      AND is_suspended = (SELECT g.is_suspended FROM public.get_profile_privileged_state(auth.uid()) g)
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
      AND verification_status = public.get_shop_verification_status(rental_shops.id)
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
      AND is_moderated_disabled = public.get_vehicle_moderated_disabled(vehicles.id)
    )
  );
