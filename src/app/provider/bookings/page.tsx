import { ProviderBookingsList, type ProviderBookingItem } from "@/components/provider/provider-bookings-list";
import { requireProviderPage } from "@/lib/auth/session";
import { fetchProviderBookings } from "@/lib/booking/provider-bookings";

export const instant = false;

export default async function ProviderBookingsPage() {
  const ctx = await requireProviderPage("/provider/bookings");
  let bookings: ProviderBookingItem[] = [];
  let loadError: string | null = null;

  if (ctx.provider) {
    const { bookings: loaded, error } = await fetchProviderBookings(ctx.provider.id);
    bookings = loaded;
    loadError = error;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.4px] text-foreground sm:text-[32px] sm:leading-[38px]">
          Bookings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Review incoming requests, manage pickups and deliveries, and track active rentals.
        </p>
      </div>
      <ProviderBookingsList initialBookings={bookings} initialError={loadError} />
    </div>
  );
}
