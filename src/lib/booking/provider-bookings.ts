import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { BookingRow } from "@/types/database";

export interface ScopedCustomerProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
}

export type ProviderBookingWithDetails = BookingRow & {
  vehicles: { id: string; title: string; unit_identifier: string } | null;
  rental_shops: { id: string; name: string } | null;
  profiles: ScopedCustomerProfile | null;
  payments?: Array<{ status: string; payment_method: string; amount: number }>;
};

/**
 * Fetches bookings owned by `providerId` using the caller's Supabase session,
 * then enriches each booking with minimal customer handover contact fields
 * (`id`, `full_name`, `email`, `phone`) strictly scoped to those owned bookings.
 */
export async function fetchProviderBookings(
  providerId: string,
  options: { status?: string | null; shopId?: string | null; includePayments?: boolean } = {}
): Promise<{ bookings: ProviderBookingWithDetails[]; error: string | null }> {
  const supabase = await createSupabaseServerClient();
  const selectFields = options.includePayments
    ? "*, vehicles(id, title, unit_identifier), rental_shops(id, name), payments(status, payment_method, amount)"
    : "*, vehicles(id, title, unit_identifier), rental_shops(id, name)";

  let query = supabase
    .from("bookings")
    .select(selectFields)
    .eq("provider_id", providerId)
    .order("start_time", { ascending: true });

  if (options.status) {
    query = query.eq("status", options.status);
  }
  if (options.shopId) {
    query = query.eq("shop_id", options.shopId);
  }

  const { data, error } = await query.returns<Array<Omit<ProviderBookingWithDetails, "profiles">>>();
  if (error) {
    return { bookings: [], error: error.message };
  }

  const rows = data ?? [];
  if (rows.length === 0) {
    return { bookings: [], error: null };
  }

  const customerIds = Array.from(new Set(rows.map((b) => b.customer_id)));
  const adminClient = createSupabaseAdminClient();
  const { data: profiles } = await adminClient
    .from("profiles")
    .select("id, full_name, email, phone")
    .in("id", customerIds)
    .returns<ScopedCustomerProfile[]>();

  const profileMap = new Map<string, ScopedCustomerProfile>();
  for (const profile of profiles ?? []) {
    profileMap.set(profile.id, {
      id: profile.id,
      full_name: profile.full_name,
      email: profile.email,
      phone: profile.phone,
    });
  }

  return {
    bookings: rows.map((row) => ({
      ...row,
      profiles: profileMap.get(row.customer_id) ?? null,
    })),
    error: null,
  };
}
