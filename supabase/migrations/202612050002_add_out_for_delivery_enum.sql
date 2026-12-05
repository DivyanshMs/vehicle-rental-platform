-- Add 'out_for_delivery' to public.booking_status enum (must commit before referencing in constraints/functions)
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'out_for_delivery' AFTER 'confirmed';
