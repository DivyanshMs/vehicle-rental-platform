import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireCustomerPage } from "@/lib/auth/session";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { BookingRow } from "@/types/database";

export const instant = false;

type CustomerBookingItem = BookingRow & {
  vehicles: { id: string; title: string; make: string; model: string; unit_identifier: string } | null;
  rental_shops: { id: string; name: string; city: string } | null;
};

const statusVariant = {
  pending: "warning",
  confirmed: "info",
  active: "success",
  completed: "success",
  cancelled_by_customer: "default",
  cancelled_by_provider: "danger",
  cancelled_by_admin: "danger",
  no_show: "danger",
  expired: "default",
} as const;

export default async function CustomerBookingsPage() {
  const ctx = await requireCustomerPage("/dashboard/bookings");
  const supabase = await createSupabaseServerClient();

  const { data: bookings } = await supabase
    .from("bookings")
    .select("*, vehicles(id, title, make, model, unit_identifier), rental_shops(id, name, city)")
    .eq("customer_id", ctx.userId)
    .order("created_at", { ascending: false })
    .returns<CustomerBookingItem[]>();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">My Bookings</h1>
          <p className="text-sm text-muted">Track upcoming, active, and past vehicle rentals.</p>
        </div>
        <Link href="/search">
          <Button>Find Vehicles</Button>
        </Link>
      </div>

      {!bookings || bookings.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          description="Search nearby approved rental shops to book your first vehicle."
          action={
            <Link href="/search">
              <Button>Explore Vehicles</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const vehicleName =
              b.vehicles?.title ||
              [b.vehicles?.make, b.vehicles?.model].filter(Boolean).join(" ") ||
              "Vehicle";
            const shopLabel = b.rental_shops
              ? `${b.rental_shops.name}${b.rental_shops.city ? ` (${b.rental_shops.city})` : ""}`
              : "Rental Shop";

            return (
              <Card key={b.id}>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle>
                      {vehicleName}
                      {b.vehicles?.unit_identifier ? ` (${b.vehicles.unit_identifier})` : ""}
                    </CardTitle>
                    <CardDescription>
                      Ref: {b.booking_reference} · {shopLabel}
                    </CardDescription>
                  </div>
                  <Badge variant={statusVariant[b.status]}>{b.status.toUpperCase()}</Badge>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p>
                      {formatDateTime(b.start_time)} → {formatDateTime(b.end_time)}
                    </p>
                  <p className="text-xs">
                    Fulfillment: {b.fulfillment_type} · Total:{" "}
                    <span className="font-semibold text-foreground">
                      {formatCurrency(b.total_amount, b.currency)}
                    </span>
                  </p>
                </div>
                <Link href={`/dashboard/bookings/${b.id}`}>
                  <Button variant="outline" size="sm">
                    View Details
                  </Button>
                </Link>
              </CardContent>
            </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
