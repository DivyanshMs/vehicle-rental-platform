-- Phase 2.1: Security, Validation, Storage, and RPC Audit Fixes
-- Additive migration; does not modify 202612010001..202612010004.

-- 1. Ensure rental_shops coordinate bounds & location point synchronization
ALTER TABLE public.rental_shops
  DROP CONSTRAINT IF EXISTS chk_rental_shops_lat_lng_bounds;

ALTER TABLE public.rental_shops
  ADD CONSTRAINT chk_rental_shops_lat_lng_bounds
  CHECK (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180);

CREATE OR REPLACE FUNCTION public.sync_rental_shop_location()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
BEGIN
  IF NEW.latitude IS NULL OR NEW.longitude IS NULL THEN
    RAISE EXCEPTION 'latitude and longitude are required' USING ERRCODE = '22023';
  END IF;
  NEW.location := extensions.ST_SetSRID(extensions.ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::extensions.geography;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_rental_shop_location ON public.rental_shops;
CREATE TRIGGER trg_sync_rental_shop_location
  BEFORE INSERT OR UPDATE OF latitude, longitude ON public.rental_shops
  FOR EACH ROW EXECUTE FUNCTION public.sync_rental_shop_location();

-- 2. Harden privilege-escalation guard triggers across Supabase pooler roles
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin()
    AND COALESCE(auth.role(), '') <> 'service_role'
    AND current_user NOT IN ('postgres', 'supabase_admin') THEN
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

CREATE OR REPLACE FUNCTION public.guard_provider_verification_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin()
    AND COALESCE(auth.role(), '') <> 'service_role'
    AND current_user NOT IN ('postgres', 'supabase_admin') THEN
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

CREATE OR REPLACE FUNCTION public.guard_shop_verification_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin()
    AND COALESCE(auth.role(), '') <> 'service_role'
    AND current_user NOT IN ('postgres', 'supabase_admin') THEN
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

CREATE OR REPLACE FUNCTION public.guard_vehicle_moderation_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin()
    AND COALESCE(auth.role(), '') <> 'service_role'
    AND current_user NOT IN ('postgres', 'supabase_admin') THEN
    IF NEW.is_moderated_disabled IS DISTINCT FROM OLD.is_moderated_disabled THEN
      RAISE EXCEPTION 'Forbidden: only administrators can moderate vehicles';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 3. Harden Storage RLS policies (suspension check + scoped UPDATE for upsert)
DROP POLICY IF EXISTS vehicle_images_provider_insert ON storage.objects;
CREATE POLICY vehicle_images_provider_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'vehicle-images'
    AND public.current_provider_id() IS NOT NULL
    AND public.is_not_suspended()
    AND (storage.foldername(name))[1] = public.current_provider_id()::text
  );

DROP POLICY IF EXISTS vehicle_images_provider_update ON storage.objects;
CREATE POLICY vehicle_images_provider_update ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'vehicle-images'
    AND public.current_provider_id() IS NOT NULL
    AND public.is_not_suspended()
    AND (storage.foldername(name))[1] = public.current_provider_id()::text
  )
  WITH CHECK (
    bucket_id = 'vehicle-images'
    AND public.current_provider_id() IS NOT NULL
    AND public.is_not_suspended()
    AND (storage.foldername(name))[1] = public.current_provider_id()::text
  );

DROP POLICY IF EXISTS vehicle_images_provider_delete ON storage.objects;
CREATE POLICY vehicle_images_provider_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'vehicle-images'
    AND (
      (
        public.current_provider_id() IS NOT NULL
        AND public.is_not_suspended()
        AND (storage.foldername(name))[1] = public.current_provider_id()::text
      )
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS provider_documents_owner_insert ON storage.objects;
CREATE POLICY provider_documents_owner_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'provider-documents'
    AND auth.uid() IS NOT NULL
    AND public.is_not_suspended()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS provider_documents_owner_update ON storage.objects;
CREATE POLICY provider_documents_owner_update ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'provider-documents'
    AND auth.uid() IS NOT NULL
    AND public.is_not_suspended()
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'provider-documents'
    AND auth.uid() IS NOT NULL
    AND public.is_not_suspended()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS provider_documents_owner_or_admin_delete ON storage.objects;
CREATE POLICY provider_documents_owner_or_admin_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'provider-documents'
    AND (
      (
        auth.uid() IS NOT NULL
        AND public.is_not_suspended()
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
      OR public.is_admin()
    )
  );

-- 4. Harden PostGIS search_nearby_shops RPC (strict input & date validation + explicit grants)
CREATE OR REPLACE FUNCTION public.search_nearby_shops(
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_radius_km DOUBLE PRECISION DEFAULT 10.0,
  p_start_time TIMESTAMPTZ DEFAULT NULL,
  p_end_time TIMESTAMPTZ DEFAULT NULL,
  p_delivery_only BOOLEAN DEFAULT false,
  p_category TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  shop_id UUID,
  shop_name TEXT,
  city TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  delivery_enabled BOOLEAN,
  delivery_fee NUMERIC(10, 2),
  distance_meters DOUBLE PRECISION,
  available_vehicle_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_radius_km DOUBLE PRECISION := COALESCE(p_radius_km, 10.0);
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
  v_offset INTEGER := GREATEST(COALESCE(p_offset, 0), 0);
  v_delivery_only BOOLEAN := COALESCE(p_delivery_only, false);
BEGIN
  IF p_lat IS NULL OR p_lat < -90 OR p_lat > 90 THEN
    RAISE EXCEPTION 'Invalid latitude: must be between -90 and 90' USING ERRCODE = '22023';
  END IF;

  IF p_lng IS NULL OR p_lng < -180 OR p_lng > 180 THEN
    RAISE EXCEPTION 'Invalid longitude: must be between -180 and 180' USING ERRCODE = '22023';
  END IF;

  IF v_radius_km < 1.0 OR v_radius_km > 100.0 THEN
    RAISE EXCEPTION 'Invalid radius_km: must be between 1 and 100' USING ERRCODE = '22023';
  END IF;

  IF (p_start_time IS NULL) <> (p_end_time IS NULL) THEN
    RAISE EXCEPTION 'Both start_time and end_time must be provided together' USING ERRCODE = '22023';
  END IF;

  IF p_start_time IS NOT NULL AND p_end_time <= p_start_time THEN
    RAISE EXCEPTION 'end_time must be strictly after start_time' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  WITH search_point AS (
    SELECT extensions.ST_SetSRID(extensions.ST_MakePoint(p_lng, p_lat), 4326)::extensions.geography AS geog
  )
  SELECT
    s.id AS shop_id,
    s.name AS shop_name,
    s.city,
    s.latitude,
    s.longitude,
    s.delivery_enabled,
    s.delivery_fee,
    extensions.ST_Distance(s.location, sp.geog) AS distance_meters,
    COUNT(v.id) AS available_vehicle_count
  FROM public.rental_shops s
  CROSS JOIN search_point sp
  JOIN public.providers p ON p.id = s.provider_id
  JOIN public.vehicles v ON v.shop_id = s.id
  WHERE p.verification_status = 'approved'
    AND p.is_suspended = false
    AND s.verification_status = 'approved'
    AND s.is_active = true
    AND v.is_active = true
    AND v.is_moderated_disabled = false
    AND (NOT v_delivery_only OR s.delivery_enabled = true)
    AND (p_category IS NULL OR v.category = p_category)
    AND extensions.ST_DWithin(s.location, sp.geog, v_radius_km * 1000.0)
    AND (
      p_start_time IS NULL
      OR (
        NOT EXISTS (
          SELECT 1 FROM public.bookings b
          WHERE b.vehicle_id = v.id
            AND b.status IN ('pending', 'confirmed', 'active')
            AND tstzrange(b.start_time, b.end_time, '[)') && tstzrange(p_start_time, p_end_time, '[)')
        )
        AND NOT EXISTS (
          SELECT 1 FROM public.vehicle_blocks vb
          WHERE vb.vehicle_id = v.id
            AND tstzrange(vb.start_time, vb.end_time, '[)') && tstzrange(p_start_time, p_end_time, '[)')
        )
      )
    )
  GROUP BY s.id, s.name, s.city, s.latitude, s.longitude, s.delivery_enabled, s.delivery_fee, sp.geog
  ORDER BY distance_meters ASC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.search_nearby_shops(
  DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, TEXT, INTEGER, INTEGER
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_nearby_shops(
  DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, TEXT, INTEGER, INTEGER
) TO anon, authenticated, service_role;

-- 5. Harden create_booking_atomic RPC (auth.uid() enforcement, no spoofing, delivery & payment checks)
CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_customer_id UUID,
  p_vehicle_id UUID,
  p_start_time TIMESTAMPTZ,
  p_end_time TIMESTAMPTZ,
  p_fulfillment_type TEXT,
  p_delivery_address TEXT DEFAULT NULL,
  p_delivery_lat DOUBLE PRECISION DEFAULT NULL,
  p_delivery_lng DOUBLE PRECISION DEFAULT NULL,
  p_payment_method TEXT DEFAULT 'online'
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller_uid UUID := auth.uid();
  v_customer_id UUID;
  v_vehicle public.vehicles%ROWTYPE;
  v_shop public.rental_shops%ROWTYPE;
  v_provider public.providers%ROWTYPE;
  v_customer public.profiles%ROWTYPE;
  v_hours NUMERIC;
  v_days INTEGER;
  v_base_amount NUMERIC(12, 2);
  v_delivery_fee NUMERIC(10, 2) := 0.00;
  v_total_amount NUMERIC(12, 2);
  v_booking public.bookings%ROWTYPE;
  v_reference TEXT;
  v_delivery_geog extensions.geography := NULL;
BEGIN
  -- Enforce caller identity: non-service callers must match auth.uid()
  IF COALESCE(auth.role(), '') = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    v_customer_id := COALESCE(p_customer_id, v_caller_uid);
  ELSE
    IF v_caller_uid IS NULL THEN
      RAISE EXCEPTION 'Authentication required to create a booking' USING ERRCODE = '42501';
    END IF;
    IF p_customer_id IS NOT NULL AND p_customer_id <> v_caller_uid THEN
      RAISE EXCEPTION 'Forbidden: cannot create booking for another customer' USING ERRCODE = '42501';
    END IF;
    v_customer_id := v_caller_uid;
  END IF;

  IF v_customer_id IS NULL THEN
    RAISE EXCEPTION 'customer_id is required' USING ERRCODE = '22023';
  END IF;

  IF p_start_time IS NULL OR p_end_time IS NULL OR p_end_time <= p_start_time THEN
    RAISE EXCEPTION 'Invalid rental window: end_time must be after start_time' USING ERRCODE = '22023';
  END IF;

  IF p_start_time <= now() THEN
    RAISE EXCEPTION 'Invalid rental window: start_time must be in the future' USING ERRCODE = '22023';
  END IF;

  IF p_fulfillment_type NOT IN ('pickup', 'delivery') THEN
    RAISE EXCEPTION 'Invalid fulfillment_type' USING ERRCODE = '22023';
  END IF;

  IF p_payment_method NOT IN ('online', 'pay_at_pickup') THEN
    RAISE EXCEPTION 'Invalid payment_method' USING ERRCODE = '22023';
  END IF;

  IF (p_delivery_lat IS NULL) <> (p_delivery_lng IS NULL) THEN
    RAISE EXCEPTION 'Both delivery_lat and delivery_lng must be provided together' USING ERRCODE = '22023';
  END IF;

  IF p_delivery_lat IS NOT NULL AND (p_delivery_lat < -90 OR p_delivery_lat > 90 OR p_delivery_lng < -180 OR p_delivery_lng > 180) THEN
    RAISE EXCEPTION 'Invalid delivery coordinates' USING ERRCODE = '22023';
  END IF;

  IF p_fulfillment_type = 'delivery' AND (p_delivery_address IS NULL OR btrim(p_delivery_address) = '') THEN
    RAISE EXCEPTION 'delivery_address is required for delivery bookings' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_customer FROM public.profiles WHERE id = v_customer_id;
  IF NOT FOUND OR v_customer.is_suspended THEN
    RAISE EXCEPTION 'Customer account is not eligible to book' USING ERRCODE = '42501';
  END IF;

  -- Lock the physical vehicle row to serialize concurrent booking requests
  SELECT * INTO v_vehicle FROM public.vehicles WHERE id = p_vehicle_id FOR UPDATE;
  IF NOT FOUND OR NOT v_vehicle.is_active OR v_vehicle.is_moderated_disabled THEN
    RAISE EXCEPTION 'Vehicle is not active or does not exist' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_shop FROM public.rental_shops WHERE id = v_vehicle.shop_id;
  IF NOT FOUND OR v_shop.verification_status <> 'approved' OR NOT v_shop.is_active THEN
    RAISE EXCEPTION 'Rental shop is not approved or active' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_provider FROM public.providers WHERE id = v_vehicle.provider_id;
  IF NOT FOUND OR v_provider.verification_status <> 'approved' OR v_provider.is_suspended THEN
    RAISE EXCEPTION 'Provider is not approved or is suspended' USING ERRCODE = 'P0002';
  END IF;

  -- Prevent provider from booking their own vehicle
  IF v_provider.user_id = v_customer_id THEN
    RAISE EXCEPTION 'Providers cannot book their own vehicles' USING ERRCODE = '42501';
  END IF;

  IF p_fulfillment_type = 'delivery' THEN
    IF NOT v_shop.delivery_enabled THEN
      RAISE EXCEPTION 'Delivery is not enabled for this shop' USING ERRCODE = '22023';
    END IF;
    v_delivery_fee := v_shop.delivery_fee;
    IF v_shop.delivery_radius_km IS NOT NULL AND p_delivery_lat IS NULL THEN
      RAISE EXCEPTION 'Delivery coordinates are required to validate shop delivery radius' USING ERRCODE = '22023';
    END IF;
    IF p_delivery_lat IS NOT NULL THEN
      v_delivery_geog := extensions.ST_SetSRID(extensions.ST_MakePoint(p_delivery_lng, p_delivery_lat), 4326)::extensions.geography;
      IF v_shop.delivery_radius_km IS NOT NULL AND extensions.ST_Distance(v_shop.location, v_delivery_geog) > (v_shop.delivery_radius_km * 1000.0) THEN
        RAISE EXCEPTION 'Delivery address is outside shop delivery radius' USING ERRCODE = '22023';
      END IF;
    END IF;
  END IF;

  -- Check maintenance / manual blocks
  IF EXISTS (
    SELECT 1 FROM public.vehicle_blocks vb
    WHERE vb.vehicle_id = p_vehicle_id
      AND tstzrange(vb.start_time, vb.end_time, '[)') && tstzrange(p_start_time, p_end_time, '[)')
  ) THEN
    RAISE EXCEPTION 'Vehicle is blocked for maintenance during the requested window' USING ERRCODE = '23P01';
  END IF;

  -- Check existing active bookings (also enforced by EXCLUDE USING GIST)
  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.vehicle_id = p_vehicle_id
      AND b.status IN ('pending', 'confirmed', 'active')
      AND tstzrange(b.start_time, b.end_time, '[)') && tstzrange(p_start_time, p_end_time, '[)')
  ) THEN
    RAISE EXCEPTION 'Vehicle is already booked during the requested window' USING ERRCODE = '23P01';
  END IF;

  -- Server-side pricing snapshot
  v_hours := EXTRACT(EPOCH FROM (p_end_time - p_start_time)) / 3600.0;
  IF v_hours < 24 AND v_vehicle.hourly_rate IS NOT NULL THEN
    v_base_amount := ROUND((CEIL(v_hours) * v_vehicle.hourly_rate)::numeric, 2);
  ELSE
    v_days := GREATEST(1, CEIL(v_hours / 24.0)::integer);
    v_base_amount := ROUND((v_days * v_vehicle.daily_rate)::numeric, 2);
  END IF;
  v_total_amount := v_base_amount + v_delivery_fee;

  v_reference := 'VRP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(extensions.gen_random_uuid()::text, '-', ''), 1, 8));

  INSERT INTO public.bookings (
    booking_reference, customer_id, vehicle_id, shop_id, provider_id,
    start_time, end_time, fulfillment_type, delivery_address, delivery_location,
    base_amount, delivery_fee, total_amount, currency, status
  ) VALUES (
    v_reference, v_customer_id, p_vehicle_id, v_shop.id, v_provider.id,
    p_start_time, p_end_time, p_fulfillment_type, p_delivery_address, v_delivery_geog,
    v_base_amount, v_delivery_fee, v_total_amount, v_vehicle.currency, 'pending'
  )
  RETURNING * INTO v_booking;

  INSERT INTO public.booking_status_history (booking_id, from_status, to_status, changed_by, note)
  VALUES (v_booking.id, NULL, 'pending', v_customer_id, 'Booking created');

  INSERT INTO public.payments (booking_id, customer_id, provider_id, amount, currency, payment_method, status)
  VALUES (v_booking.id, v_customer_id, v_provider.id, v_total_amount, v_vehicle.currency, p_payment_method, 'unpaid');

  RETURN v_booking;
END;
$$;

REVOKE ALL ON FUNCTION public.create_booking_atomic(
  UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_booking_atomic(
  UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT
) TO authenticated, service_role;
