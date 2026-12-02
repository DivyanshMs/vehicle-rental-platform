import { ProviderBookingsList, type ProviderBookingItem } from "@/components/provider/provider-bookings-list";
import { requireProviderPage } from "@/lib/auth/session";
import { fetchProviderBookings } from "@/lib/booking/provider-bookings";

export const instant = false;

export default async function ProviderBookingsPage() {
  const ctx = await requireProviderPage("/provider/bookings");
  let bookings: ProviderBookingItem[] = [];

  if (ctx.provider) {
    const { bookings: loaded } = await fetchProviderBookings(ctx.provider.id);
    bookings = loaded;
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
