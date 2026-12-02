import { ProviderBookingsList, type ProviderBookingItem } from "@/components/provider/provider-bookings-list";
import { requireProviderPage } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

export default async function ProviderBookingsPage() {
  const ctx = await requireProviderPage("/provider/bookings");
  let bookings: ProviderBookingItem[] = [];

  if (ctx.provider) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("bookings")
      .select(
        "*, vehicles(id, title, unit_identifier), rental_shops(id, name), profiles!bookings_customer_id_fkey(id, full_name, email, phone)"
      )
      .eq("provider_id", ctx.provider.id)
      .order("start_time", { ascending: true })
      .returns<ProviderBookingItem[]>();
    bookings = data ?? [];
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Booking Fulfillment</h1>
        <p className="text-sm text-muted">
          Accept or reject incoming requests, track vehicle handover, and complete returns.
        </p>
      </div>
      <ProviderBookingsList initialBookings={bookings} />
    </div>
  );
}
