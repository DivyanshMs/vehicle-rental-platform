-- Phase 10: Platform Settings table for Admin Console
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id UUID PRIMARY KEY DEFAULT '00000000-0000-0000-0000-000000000001'::uuid,
  default_search_radius_km NUMERIC(5, 2) NOT NULL DEFAULT 10.00 CHECK (default_search_radius_km >= 1 AND default_search_radius_km <= 100),
  online_hold_minutes INTEGER NOT NULL DEFAULT 30 CHECK (online_hold_minutes >= 5 AND online_hold_minutes <= 120),
  free_cancellation_hours INTEGER NOT NULL DEFAULT 24 CHECK (free_cancellation_hours >= 0 AND free_cancellation_hours <= 168),
  maintenance_mode BOOLEAN NOT NULL DEFAULT false,
  support_email TEXT NOT NULL DEFAULT 'support@strada.local',
  updated_by UUID REFERENCES public.profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (id)
VALUES ('00000000-0000-0000-0000-000000000001'::uuid)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_settings_admin_select ON public.platform_settings;
CREATE POLICY platform_settings_admin_select ON public.platform_settings
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS platform_settings_admin_update ON public.platform_settings;
CREATE POLICY platform_settings_admin_update ON public.platform_settings
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

GRANT SELECT, UPDATE ON public.platform_settings TO authenticated;

DROP TRIGGER IF EXISTS trg_platform_settings_updated_at ON public.platform_settings;
CREATE TRIGGER trg_platform_settings_updated_at
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
