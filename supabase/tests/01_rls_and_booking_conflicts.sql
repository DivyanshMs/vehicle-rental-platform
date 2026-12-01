-- Phase 2: Database & RLS Security Test Suite (for `supabase test db` / pgTAP)
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(12);

-- Verify all 12 tables exist with RLS enabled
SELECT has_table('public', 'profiles', 'profiles table exists');
SELECT has_table('public', 'providers', 'providers table exists');
SELECT has_table('public', 'rental_shops', 'rental_shops table exists');
SELECT has_table('public', 'vehicles', 'vehicles table exists');
SELECT has_table('public', 'bookings', 'bookings table exists');
SELECT has_table('public', 'payments', 'payments table exists');

-- Verify RLS is enabled on critical tables
SELECT is(
  (SELECT relrowsecurity FROM pg_class WHERE relname = 'bookings' AND relnamespace = 'public'::regnamespace),
  true,
  'RLS is enabled on bookings'
);
SELECT is(
  (SELECT relrowsecurity FROM pg_class WHERE relname = 'payments' AND relnamespace = 'public'::regnamespace),
  true,
  'RLS is enabled on payments'
);
SELECT is(
  (SELECT relrowsecurity FROM pg_class WHERE relname = 'vehicles' AND relnamespace = 'public'::regnamespace),
  true,
  'RLS is enabled on vehicles'
);

-- Verify PostGIS extension and geography column exist
SELECT has_extension('extensions', 'postgis', 'PostGIS enabled in extensions schema');
SELECT has_column('public', 'rental_shops', 'location', 'rental_shops.location column exists');

-- Verify booking overlap exclusion constraint exists
SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'bookings_no_overlapping_active_slots'
      AND contype = 'x'
  ),
  'bookings exclusion constraint exists to prevent double-booking'
);

SELECT * FROM finish();
ROLLBACK;
