import Link from "next/link";
import {
  CustomerBookingsList,
  type CustomerBookingRecord,
} from "@/components/customer/customer-bookings-list";
import { requireCustomerPage } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

export default async function CustomerBookingsPage() {
  const ctx = await requireCustomerPage("/dashboard/bookings");
  const supabase = await createSupabaseServerClient();

  const { data: bookings, error } = await supabase
    .from("bookings")
    .select(
      "id, booking_reference, status, start_time, end_time, fulfillment_type, delivery_address, total_amount, currency, created_at, vehicles(id, title, make, model, unit_identifier, category, vehicle_images(id, public_url, is_primary)), rental_shops(id, name, city)"
    )
    .eq("customer_id", ctx.userId)
    .order("created_at", { ascending: false })
    .returns<CustomerBookingRecord[]>();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground md:text-[32px] md:leading-[1.15]">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-muted">
            View your upcoming pickups, active rentals, and past reservations.
          </p>
        </div>

        <Link
          href="/search"
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-[6px] bg-accent px-4 text-sm font-semibold text-on-accent transition-[background-color,border-color,color,filter] duration-[120ms] ease-out hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          Browse vehicles
        </Link>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger-container p-4 text-sm text-on-danger-container"
        >
          Unable to load your bookings right now. Please refresh the page and try again.
        </div>
      ) : (
        <CustomerBookingsList initialBookings={bookings ?? []} />
      )}
    </div>
  );
}
