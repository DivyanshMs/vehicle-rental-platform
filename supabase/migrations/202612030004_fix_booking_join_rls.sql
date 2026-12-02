-- Fix customer booking join visibility (vehicles & rental_shops) without exposing public.providers
-- and without causing 42P17 RLS recursion.

CREATE OR REPLACE FUNCTION public.is_provider_approved_and_active(p_provider_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.providers p
    WHERE p.id = p_provider_id
      AND p.verification_status = 'approved'
      AND p.is_suspended = false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_shop_approved_and_active(p_shop_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.rental_shops s
    WHERE s.id = p_shop_id
      AND s.verification_status = 'approved'
      AND s.is_active = true
      AND public.is_provider_approved_and_active(s.provider_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.customer_has_booking_for_shop(p_shop_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.bookings b
      WHERE b.shop_id = p_shop_id
        AND b.customer_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.customer_has_booking_for_vehicle(p_vehicle_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.bookings b
      WHERE b.vehicle_id = p_vehicle_id
        AND b.customer_id = auth.uid()
    );
$$;

DROP POLICY IF EXISTS rental_shops_select_public_own_admin ON public.rental_shops;
CREATE POLICY rental_shops_select_public_own_admin ON public.rental_shops
  FOR SELECT USING (
    (
      verification_status = 'approved'
      AND is_active = true
      AND public.is_provider_approved_and_active(provider_id)
    )
    OR provider_id = public.current_provider_id()
    OR public.is_admin()
    OR public.customer_has_booking_for_shop(id)
  );

DROP POLICY IF EXISTS vehicles_select_public_own_admin ON public.vehicles;
CREATE POLICY vehicles_select_public_own_admin ON public.vehicles
  FOR SELECT USING (
    (
      is_active = true
      AND is_moderated_disabled = false
      AND public.is_shop_approved_and_active(shop_id)
    )
    OR provider_id = public.current_provider_id()
    OR public.is_admin()
    OR public.customer_has_booking_for_vehicle(id)
  );
