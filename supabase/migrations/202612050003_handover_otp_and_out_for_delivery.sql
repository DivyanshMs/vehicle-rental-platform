-- Handover OTP Verification & Out-for-Delivery Milestone
-- Additive migration; does not modify earlier migrations.

-- 1. Optional delivery dispatch metadata on bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS out_for_delivery_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS delivery_partner_name TEXT NULL,
  ADD COLUMN IF NOT EXISTS delivery_partner_phone TEXT NULL,
  ADD COLUMN IF NOT EXISTS delivery_eta_note TEXT NULL;

-- 2. Update GIST exclusion constraint so 'out_for_delivery' is a blocking status
ALTER TABLE public.bookings
  DROP CONSTRAINT IF EXISTS bookings_no_overlapping_active_slots;

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_no_overlapping_active_slots EXCLUDE USING GIST (
    vehicle_id WITH =,
    tstzrange(start_time, end_time, '[)') WITH &&
  ) WHERE (status IN ('pending', 'confirmed', 'out_for_delivery', 'active'));

-- 3. Dedicated booking_handover_otps table
CREATE TABLE IF NOT EXISTS public.booking_handover_otps (
  booking_id UUID PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  otp_code TEXT NOT NULL CHECK (otp_code ~ '^\d{6}$'),
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  locked_until TIMESTAMPTZ NULL,
  verified_at TIMESTAMPTZ NULL,
  verified_by UUID NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.booking_handover_otps ENABLE ROW LEVEL SECURITY;

-- Customers can read ONLY their own booking's OTP while in 'confirmed' or 'out_for_delivery'
-- Providers have ZERO direct SELECT/INSERT/UPDATE/DELETE access via Supabase client
DROP POLICY IF EXISTS booking_handover_otps_customer_select ON public.booking_handover_otps;
CREATE POLICY booking_handover_otps_customer_select ON public.booking_handover_otps
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_handover_otps.booking_id
        AND b.customer_id = auth.uid()
        AND b.status IN ('confirmed', 'out_for_delivery')
    )
  );

REVOKE ALL ON public.booking_handover_otps FROM anon, authenticated;
GRANT SELECT ON public.booking_handover_otps TO authenticated;

-- 4. Backfill 6-digit OTPs for any existing confirmed / out_for_delivery bookings
INSERT INTO public.booking_handover_otps (booking_id, otp_code)
SELECT
  b.id,
  LPAD((FLOOR(random() * 900000) + 100000)::int::text, 6, '0')
FROM public.bookings b
WHERE b.status IN ('confirmed', 'out_for_delivery')
ON CONFLICT (booking_id) DO NOTHING;

-- 5. Update search_nearby_shops to treat 'out_for_delivery' as blocking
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
  v_check_start TIMESTAMPTZ := COALESCE(p_start_time, now());
  v_check_end TIMESTAMPTZ := COALESCE(p_end_time, now() + interval '1 second');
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
    AND NOT EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.vehicle_id = v.id
        AND b.status IN ('pending', 'confirmed', 'out_for_delivery', 'active')
        AND NOT (b.status = 'pending' AND b.expires_at IS NOT NULL AND b.expires_at <= now())
        AND tstzrange(b.start_time, b.end_time, '[)') && tstzrange(v_check_start, v_check_end, '[)')
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.vehicle_blocks vb
      WHERE vb.vehicle_id = v.id
        AND tstzrange(vb.start_time, vb.end_time, '[)') && tstzrange(v_check_start, v_check_end, '[)')
    )
  GROUP BY s.id, s.name, s.city, s.latitude, s.longitude, s.delivery_enabled, s.delivery_fee, sp.geog
  ORDER BY distance_meters ASC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;
