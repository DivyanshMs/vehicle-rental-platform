-- Phase 2: Storage Buckets, Storage Policies, PostGIS Search RPC, and Atomic Booking RPC

-- 1. Storage Buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'vehicle-images',
  'vehicle-images',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'provider-documents',
  'provider-documents',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS for vehicle-images (public read, owning provider write/delete)
CREATE POLICY vehicle_images_public_read ON storage.objects
  FOR SELECT USING (bucket_id = 'vehicle-images');

CREATE POLICY vehicle_images_provider_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'vehicle-images'
    AND public.current_provider_id() IS NOT NULL
    AND (storage.foldername(name))[1] = public.current_provider_id()::text
  );

CREATE POLICY vehicle_images_provider_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'vehicle-images'
    AND (
      (storage.foldername(name))[1] = public.current_provider_id()::text
      OR public.is_admin()
    )
  );

-- Storage RLS for provider-documents (private: owner user or admin only)
CREATE POLICY provider_documents_owner_or_admin_read ON storage.objects
  FOR SELECT USING (
    bucket_id = 'provider-documents'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

CREATE POLICY provider_documents_owner_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'provider-documents'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY provider_documents_owner_or_admin_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'provider-documents'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- 2. PostGIS Radius Search RPC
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
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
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
    AND (NOT p_delivery_only OR s.delivery_enabled = true)
    AND (p_category IS NULL OR v.category = p_category)
    AND extensions.ST_DWithin(s.location, sp.geog, GREATEST(1.0, LEAST(p_radius_km, 100.0)) * 1000.0)
    AND (
      p_start_time IS NULL
      OR p_end_time IS NULL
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
  LIMIT LEAST(GREATEST(p_limit, 1), 100)
  OFFSET GREATEST(p_offset, 0);
$$;

-- 3. Atomic Booking Creation RPC (prevents simultaneous double-booking)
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
  IF p_end_time <= p_start_time THEN
    RAISE EXCEPTION 'Invalid rental window: end_time must be after start_time' USING ERRCODE = '22023';
  END IF;

  IF p_start_time <= now() THEN
    RAISE EXCEPTION 'Invalid rental window: start_time must be in the future' USING ERRCODE = '22023';
  END IF;

  IF p_fulfillment_type NOT IN ('pickup', 'delivery') THEN
    RAISE EXCEPTION 'Invalid fulfillment_type' USING ERRCODE = '22023';
  END IF;

  IF p_fulfillment_type = 'delivery' AND (p_delivery_address IS NULL OR btrim(p_delivery_address) = '') THEN
    RAISE EXCEPTION 'delivery_address is required for delivery bookings' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_customer FROM public.profiles WHERE id = p_customer_id;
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

  IF p_fulfillment_type = 'delivery' THEN
    IF NOT v_shop.delivery_enabled THEN
      RAISE EXCEPTION 'Delivery is not enabled for this shop' USING ERRCODE = '22023';
    END IF;
    v_delivery_fee := v_shop.delivery_fee;
    IF p_delivery_lat IS NOT NULL AND p_delivery_lng IS NOT NULL THEN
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

  v_reference := 'VRP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(extensions.gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.bookings (
    booking_reference, customer_id, vehicle_id, shop_id, provider_id,
    start_time, end_time, fulfillment_type, delivery_address, delivery_location,
    base_amount, delivery_fee, total_amount, currency, status
  ) VALUES (
    v_reference, p_customer_id, p_vehicle_id, v_shop.id, v_provider.id,
    p_start_time, p_end_time, p_fulfillment_type, p_delivery_address, v_delivery_geog,
    v_base_amount, v_delivery_fee, v_total_amount, v_vehicle.currency, 'pending'
  )
  RETURNING * INTO v_booking;

  INSERT INTO public.booking_status_history (booking_id, from_status, to_status, changed_by, note)
  VALUES (v_booking.id, NULL, 'pending', p_customer_id, 'Booking created');

  INSERT INTO public.payments (booking_id, customer_id, provider_id, amount, currency, payment_method, status)
  VALUES (v_booking.id, p_customer_id, v_provider.id, v_total_amount, v_vehicle.currency, p_payment_method, 'unpaid');

  RETURN v_booking;
END;
$$;
