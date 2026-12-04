import {
  BookingManagementList,
  type AdminBookingItem,
} from "@/components/admin/booking-management-list";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function AdminBookingsPage() {
  await requireAdminPage("/admin/bookings");
  const adminClient = createSupabaseAdminClient();

  const { data: bookings } = await adminClient
    .from("bookings")
    .select(
      "*, vehicles(id, title, unit_identifier), rental_shops(id, name, city), profiles!bookings_customer_id_fkey(id, full_name, email)"
    )
    .order("created_at", { ascending: false })
    .returns<AdminBookingItem[]>();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[32px] sm:leading-[38px]">
          Booking Oversight
        </h1>
        <p className="mt-1 text-sm text-muted">
          Monitor all marketplace reservations and perform administrative cancellations when needed.
        </p>
      </div>
      <BookingManagementList initialBookings={bookings ?? []} />
    </div>
  );
}
