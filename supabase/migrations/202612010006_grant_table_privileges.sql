-- Phase 3.1: Explicit PostgreSQL Table & Schema Privileges
-- Ensures anon, authenticated, and service_role have least-privilege access
-- before Row Level Security (RLS) policies are evaluated.

GRANT USAGE ON SCHEMA public, extensions TO anon, authenticated, service_role;

-- Public read-only discovery tables (gated by RLS to approved + active rows)
GRANT SELECT ON public.rental_shops, public.vehicles, public.vehicle_images TO anon;

-- Authenticated user & provider operations (strictly gated by RLS & guard triggers)
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.providers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rental_shops, public.vehicles TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.vehicle_images, public.vehicle_blocks TO authenticated;
GRANT SELECT ON public.bookings, public.booking_status_history, public.payments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.complaints TO authenticated;

-- Admin-only audit & webhook tables (gated by is_admin() RLS)
GRANT SELECT ON public.audit_logs, public.payment_webhook_events TO authenticated;

-- Service role full access for server-side admin/webhook/cron operations
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;
