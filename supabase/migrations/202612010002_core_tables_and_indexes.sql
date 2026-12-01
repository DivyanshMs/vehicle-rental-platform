-- Phase 2: Core Tables, Relationships, Constraints, and Indexes

-- 1. profiles (extends auth.users)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'customer',
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  is_suspended BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Automatically create a customer profile on auth.users signup (never self-assign admin)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, role, full_name, email)
  VALUES (
    NEW.id,
    'customer',
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. providers
CREATE TABLE public.providers (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  business_email TEXT NOT NULL,
  business_phone TEXT NOT NULL,
  registration_number TEXT,
  tax_id TEXT,
  document_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  rejection_reason TEXT,
  verified_by UUID REFERENCES public.profiles(id),
  verified_at TIMESTAMPTZ,
  is_suspended BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. rental_shops
CREATE TABLE public.rental_shops (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  description TEXT,
  phone TEXT NOT NULL,
  address_line TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  location extensions.GEOGRAPHY(POINT, 4326) NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  operating_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  delivery_enabled BOOLEAN NOT NULL DEFAULT false,
  delivery_radius_km NUMERIC(5, 2),
  delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (delivery_fee >= 0),
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  rejection_reason TEXT,
  verified_by UUID REFERENCES public.profiles(id),
  verified_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, provider_id)
);

-- 4. vehicles (physical unit inventory)
CREATE TABLE public.vehicles (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  shop_id UUID NOT NULL,
  provider_id UUID NOT NULL,
  unit_identifier TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  year INTEGER NOT NULL CHECK (year >= 1950 AND year <= 2100),
  transmission TEXT NOT NULL,
  fuel_type TEXT NOT NULL,
  seating_capacity INTEGER NOT NULL CHECK (seating_capacity > 0),
  specs JSONB NOT NULL DEFAULT '{}'::jsonb,
  hourly_rate NUMERIC(10, 2) CHECK (hourly_rate IS NULL OR hourly_rate >= 0),
  daily_rate NUMERIC(10, 2) NOT NULL CHECK (daily_rate > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_moderated_disabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (shop_id, provider_id) REFERENCES public.rental_shops(id, provider_id) ON DELETE RESTRICT,
  UNIQUE (shop_id, unit_identifier),
  UNIQUE (id, provider_id)
);

-- 5. vehicle_images
CREATE TABLE public.vehicle_images (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  vehicle_id UUID NOT NULL,
  provider_id UUID NOT NULL,
  storage_path TEXT NOT NULL,
  public_url TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (vehicle_id, provider_id) REFERENCES public.vehicles(id, provider_id) ON DELETE CASCADE
);

-- 6. vehicle_blocks (maintenance / offline blocks)
CREATE TABLE public.vehicle_blocks (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  vehicle_id UUID NOT NULL,
  provider_id UUID NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL CHECK (end_time > start_time),
  reason TEXT,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (vehicle_id, provider_id) REFERENCES public.vehicles(id, provider_id) ON DELETE CASCADE
);

-- 7. bookings (with database-level double-booking prevention)
CREATE TABLE public.bookings (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  booking_reference TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  vehicle_id UUID NOT NULL,
  shop_id UUID NOT NULL,
  provider_id UUID NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL CHECK (end_time > start_time),
  fulfillment_type TEXT NOT NULL CHECK (fulfillment_type IN ('pickup', 'delivery')),
  delivery_address TEXT,
  delivery_location extensions.GEOGRAPHY(POINT, 4326),
  base_amount NUMERIC(12, 2) NOT NULL CHECK (base_amount >= 0),
  delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (delivery_fee >= 0),
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status public.booking_status NOT NULL DEFAULT 'pending',
  cancellation_reason TEXT,
  cancelled_by UUID REFERENCES public.profiles(id),
  cancelled_at TIMESTAMPTZ,
  confirmed_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (vehicle_id, provider_id) REFERENCES public.vehicles(id, provider_id) ON DELETE RESTRICT,
  FOREIGN KEY (shop_id, provider_id) REFERENCES public.rental_shops(id, provider_id) ON DELETE RESTRICT,
  CONSTRAINT bookings_no_overlapping_active_slots EXCLUDE USING GIST (
    vehicle_id WITH =,
    tstzrange(start_time, end_time, '[)') WITH &&
  ) WHERE (status IN ('pending', 'confirmed', 'active'))
);

-- 8. booking_status_history
CREATE TABLE public.booking_status_history (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  from_status public.booking_status,
  to_status public.booking_status NOT NULL,
  changed_by UUID NOT NULL REFERENCES public.profiles(id),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. payments
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE RESTRICT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  payment_method TEXT NOT NULL DEFAULT 'online' CHECK (payment_method IN ('online', 'pay_at_pickup')),
  status public.payment_status NOT NULL DEFAULT 'unpaid',
  gateway TEXT NOT NULL DEFAULT 'razorpay',
  gateway_order_id TEXT UNIQUE,
  gateway_payment_id TEXT UNIQUE,
  refunded_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (refunded_amount >= 0),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. payment_webhook_events
CREATE TABLE public.payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  gateway TEXT NOT NULL DEFAULT 'razorpay',
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  gateway_order_id TEXT,
  gateway_payment_id TEXT,
  payload JSONB NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'processed',
  error_message TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (gateway, event_id)
);

-- 11. complaints
CREATE TABLE public.complaints (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  filed_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  against_provider_id UUID REFERENCES public.providers(id) ON DELETE RESTRICT,
  against_customer_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  category TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status public.complaint_status NOT NULL DEFAULT 'open',
  provider_response TEXT,
  responded_at TIMESTAMPTZ,
  resolution_notes TEXT,
  resolved_by UUID REFERENCES public.profiles(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (against_provider_id IS NOT NULL OR against_customer_id IS NOT NULL)
);

-- 12. audit_logs
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES public.profiles(id),
  actor_role public.user_role NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_rental_shops_location ON public.rental_shops USING GIST (location);
CREATE INDEX idx_rental_shops_provider_id ON public.rental_shops (provider_id);
CREATE INDEX idx_rental_shops_visibility ON public.rental_shops (verification_status, is_active);

CREATE INDEX idx_vehicles_shop_visibility ON public.vehicles (shop_id, is_active, is_moderated_disabled);
CREATE INDEX idx_vehicles_provider_id ON public.vehicles (provider_id);
CREATE INDEX idx_vehicle_images_vehicle_id ON public.vehicle_images (vehicle_id);
CREATE INDEX idx_vehicle_blocks_range ON public.vehicle_blocks USING GIST (vehicle_id, tstzrange(start_time, end_time, '[)'));

CREATE INDEX idx_bookings_customer_created ON public.bookings (customer_id, created_at DESC);
CREATE INDEX idx_bookings_provider_status_start ON public.bookings (provider_id, status, start_time);
CREATE INDEX idx_booking_status_history_booking_id ON public.booking_status_history (booking_id, created_at);

CREATE INDEX idx_payments_booking_id ON public.payments (booking_id);
CREATE INDEX idx_payments_status_created ON public.payments (status, created_at);
CREATE INDEX idx_complaints_status_created ON public.complaints (status, created_at DESC);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id, created_at DESC);

-- updated_at triggers
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_providers_updated_at BEFORE UPDATE ON public.providers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_rental_shops_updated_at BEFORE UPDATE ON public.rental_shops FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_vehicles_updated_at BEFORE UPDATE ON public.vehicles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_bookings_updated_at BEFORE UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_complaints_updated_at BEFORE UPDATE ON public.complaints FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
