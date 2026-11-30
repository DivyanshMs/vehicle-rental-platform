/**
 * Service layer boundary for backend integrations (Supabase, PostGIS, Razorpay).
 * Concrete service modules will be implemented in Phases 2–7.
 */
export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string };
