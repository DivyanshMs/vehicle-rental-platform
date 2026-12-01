-- Phase 2: Row Level Security (RLS) & Privilege Escalation Guards

-- Helper functions (SECURITY DEFINER with locked search_path)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_not_suspended()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT NOT is_suspended FROM public.profiles WHERE id = auth.uid()), false);
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT role = 'admin' AND NOT is_suspended FROM public.profiles WHERE id = auth.uid()),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.current_provider_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.providers WHERE user_id = auth.uid();
$$;

-- Trigger guards against privilege escalation via direct UPDATE
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() AND current_user <> 'postgres' AND current_user <> 'service_role' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Forbidden: cannot modify role';
    END IF;
    IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      RAISE EXCEPTION 'Forbidden: cannot modify suspension status';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_profile_privileged_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privileged_fields();

CREATE OR REPLACE FUNCTION public.guard_provider_verification_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() AND current_user <> 'postgres' AND current_user <> 'service_role' THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status AND NEW.verification_status <> 'pending' THEN
      RAISE EXCEPTION 'Forbidden: only administrators can approve, reject, or suspend providers';
    END IF;
    IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      RAISE EXCEPTION 'Forbidden: only administrators can modify provider suspension';
    END IF;
    IF NEW.verified_by IS DISTINCT FROM OLD.verified_by OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
      RAISE EXCEPTION 'Forbidden: cannot modify verification metadata';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_provider_verification_fields
  BEFORE UPDATE ON public.providers
  FOR EACH ROW EXECUTE FUNCTION public.guard_provider_verification_fields();

CREATE OR REPLACE FUNCTION public.guard_shop_verification_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() AND current_user <> 'postgres' AND current_user <> 'service_role' THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
      RAISE EXCEPTION 'Forbidden: only administrators can modify shop verification status';
    END IF;
    IF NEW.verified_by IS DISTINCT FROM OLD.verified_by OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
      RAISE EXCEPTION 'Forbidden: cannot modify shop verification metadata';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_shop_verification_fields
  BEFORE UPDATE ON public.rental_shops
  FOR EACH ROW EXECUTE FUNCTION public.guard_shop_verification_fields();

CREATE OR REPLACE FUNCTION public.guard_vehicle_moderation_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() AND current_user <> 'postgres' AND current_user <> 'service_role' THEN
    IF NEW.is_moderated_disabled IS DISTINCT FROM OLD.is_moderated_disabled THEN
      RAISE EXCEPTION 'Forbidden: only administrators can moderate vehicles';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_vehicle_moderation_fields
  BEFORE UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.guard_vehicle_moderation_fields();

-- Enable RLS on all application tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 1. profiles policies
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

CREATE POLICY profiles_update_own_or_admin ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- 2. providers policies (sensitive columns never publicly exposed)
CREATE POLICY providers_select_own_or_admin ON public.providers
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY providers_insert_own ON public.providers
  FOR INSERT WITH CHECK (
    user_id = auth.uid()
    AND public.is_not_suspended()
    AND verification_status = 'pending'
    AND is_suspended = false
  );

CREATE POLICY providers_update_own_or_admin ON public.providers
  FOR UPDATE USING (
    (user_id = auth.uid() AND public.is_not_suspended() AND verification_status IN ('pending', 'rejected'))
    OR public.is_admin()
  )
  WITH CHECK (
    (user_id = auth.uid() AND verification_status IN ('pending', 'rejected'))
    OR public.is_admin()
  );

-- 3. rental_shops policies
CREATE POLICY rental_shops_select_public_own_admin ON public.rental_shops
  FOR SELECT USING (
    (
      verification_status = 'approved'
      AND is_active = true
      AND EXISTS (
        SELECT 1 FROM public.providers p
        WHERE p.id = rental_shops.provider_id
          AND p.verification_status = 'approved'
          AND p.is_suspended = false
      )
    )
    OR provider_id = public.current_provider_id()
    OR public.is_admin()
  );

CREATE POLICY rental_shops_insert_own_approved_provider ON public.rental_shops
  FOR INSERT WITH CHECK (
    provider_id = public.current_provider_id()
    AND public.is_not_suspended()
    AND verification_status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.providers p
      WHERE p.id = public.current_provider_id()
        AND p.verification_status = 'approved'
        AND p.is_suspended = false
    )
  );

CREATE POLICY rental_shops_update_own_or_admin ON public.rental_shops
  FOR UPDATE USING (
    (provider_id = public.current_provider_id() AND public.is_not_suspended())
    OR public.is_admin()
  )
  WITH CHECK (
    provider_id = public.current_provider_id()
    OR public.is_admin()
  );

CREATE POLICY rental_shops_delete_own_or_admin ON public.rental_shops
  FOR DELETE USING (
    (provider_id = public.current_provider_id() AND public.is_not_suspended())
    OR public.is_admin()
  );

-- 4. vehicles policies
CREATE POLICY vehicles_select_public_own_admin ON public.vehicles
  FOR SELECT USING (
    (
      is_active = true
      AND is_moderated_disabled = false
      AND EXISTS (
        SELECT 1
        FROM public.rental_shops s
        JOIN public.providers p ON p.id = s.provider_id
        WHERE s.id = vehicles.shop_id
          AND s.verification_status = 'approved'
          AND s.is_active = true
          AND p.verification_status = 'approved'
          AND p.is_suspended = false
      )
    )
    OR provider_id = public.current_provider_id()
    OR public.is_admin()
  );

CREATE POLICY vehicles_insert_own_provider ON public.vehicles
  FOR INSERT WITH CHECK (
    provider_id = public.current_provider_id()
    AND public.is_not_suspended()
    AND is_moderated_disabled = false
    AND EXISTS (
      SELECT 1 FROM public.rental_shops s
      WHERE s.id = vehicles.shop_id
        AND s.provider_id = public.current_provider_id()
    )
  );

CREATE POLICY vehicles_update_own_or_admin ON public.vehicles
  FOR UPDATE USING (
    (provider_id = public.current_provider_id() AND public.is_not_suspended())
    OR public.is_admin()
  )
  WITH CHECK (
    provider_id = public.current_provider_id()
    OR public.is_admin()
  );

CREATE POLICY vehicles_delete_own_or_admin ON public.vehicles
  FOR DELETE USING (
    (provider_id = public.current_provider_id() AND public.is_not_suspended())
    OR public.is_admin()
  );

-- 5. vehicle_images policies
CREATE POLICY vehicle_images_select_public_own_admin ON public.vehicle_images
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.vehicles v
      WHERE v.id = vehicle_images.vehicle_id
    )
  );

CREATE POLICY vehicle_images_insert_own_provider ON public.vehicle_images
  FOR INSERT WITH CHECK (
    provider_id = public.current_provider_id()
    AND public.is_not_suspended()
  );

CREATE POLICY vehicle_images_delete_own_or_admin ON public.vehicle_images
  FOR DELETE USING (
    (provider_id = public.current_provider_id() AND public.is_not_suspended())
    OR public.is_admin()
  );

-- 6. vehicle_blocks policies (never exposed publicly)
CREATE POLICY vehicle_blocks_select_own_or_admin ON public.vehicle_blocks
  FOR SELECT USING (
    provider_id = public.current_provider_id()
    OR public.is_admin()
  );

CREATE POLICY vehicle_blocks_insert_own_provider ON public.vehicle_blocks
  FOR INSERT WITH CHECK (
    provider_id = public.current_provider_id()
    AND public.is_not_suspended()
  );

CREATE POLICY vehicle_blocks_delete_own_or_admin ON public.vehicle_blocks
  FOR DELETE USING (
    (provider_id = public.current_provider_id() AND public.is_not_suspended())
    OR public.is_admin()
  );

-- 7. bookings & booking_status_history policies
-- Mutations happen via validated server-side RPCs / Route Handlers
CREATE POLICY bookings_select_involved_or_admin ON public.bookings
  FOR SELECT USING (
    customer_id = auth.uid()
    OR provider_id = public.current_provider_id()
    OR public.is_admin()
  );

CREATE POLICY booking_status_history_select_involved_or_admin ON public.booking_status_history
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_status_history.booking_id
        AND (b.customer_id = auth.uid() OR b.provider_id = public.current_provider_id() OR public.is_admin())
    )
  );

-- 8. payments policies (client writes completely forbidden)
CREATE POLICY payments_select_involved_or_admin ON public.payments
  FOR SELECT USING (
    customer_id = auth.uid()
    OR provider_id = public.current_provider_id()
    OR public.is_admin()
  );

-- 9. payment_webhook_events & audit_logs (admin read-only)
CREATE POLICY payment_webhook_events_admin_select ON public.payment_webhook_events
  FOR SELECT USING (public.is_admin());

CREATE POLICY audit_logs_admin_select ON public.audit_logs
  FOR SELECT USING (public.is_admin());

-- 10. complaints policies
CREATE POLICY complaints_select_involved_or_admin ON public.complaints
  FOR SELECT USING (
    filed_by = auth.uid()
    OR against_provider_id = public.current_provider_id()
    OR against_customer_id = auth.uid()
    OR public.is_admin()
  );

CREATE POLICY complaints_insert_involved ON public.complaints
  FOR INSERT WITH CHECK (
    filed_by = auth.uid()
    AND public.is_not_suspended()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = complaints.booking_id
        AND (b.customer_id = auth.uid() OR b.provider_id = public.current_provider_id())
    )
  );

CREATE POLICY complaints_update_admin_only ON public.complaints
  FOR UPDATE USING (public.is_admin())
  WITH CHECK (public.is_admin());
