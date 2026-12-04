import Link from "next/link";
import { notFound } from "next/navigation";
import { CancelBookingButton } from "@/components/customer/cancel-booking-button";
import { RazorpayPayButton } from "@/components/customer/razorpay-pay-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireCustomerPage } from "@/lib/auth/session";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { BookingRow, PaymentRow } from "@/types/database";

export const instant = false;

type BookingDetail = BookingRow & {
  vehicles: { id: string; title: string; unit_identifier: string; category: string } | null;
  rental_shops: { id: string; name: string; address_line: string; city: string; phone: string } | null;
  booking_status_history: Array<{
    id: string;
    from_status: string | null;
    to_status: string;
    note: string | null;
    created_at: string;
  }>;
  payments: PaymentRow[];
};

export default async function CustomerBookingDetailPage({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  const ctx = await requireCustomerPage("/dashboard/bookings");
  const { bookingId } = await params;

  const supabase = await createSupabaseServerClient();
  const { data: booking } = await supabase
    .from("bookings")
    .select(
      "*, vehicles(id, title, unit_identifier, category), rental_shops(id, name, address_line, city, phone), booking_status_history(*), payments(*)"
    )
    .eq("id", bookingId)
    .eq("customer_id", ctx.userId)
    .maybeSingle<BookingDetail>();

  if (!booking) {
    notFound();
  }

  const canCancel = booking.status === "pending" || booking.status === "confirmed";
  const payment = booking.payments?.[0];
  const canPayOnline =
    booking.status === "pending" &&
    (!payment ||
      payment.status === "unpaid" ||
      payment.status === "initiated" ||
      payment.status === "failed");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Booking {booking.booking_reference}
          </h1>
          <p className="text-sm text-muted">
            {booking.vehicles?.title} ({booking.vehicles?.unit_identifier})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/dashboard/bookings">
            <Button variant="outline" size="sm">
              Back to Bookings
            </Button>
          </Link>
          {canPayOnline && <RazorpayPayButton bookingId={booking.id} size="sm" />}
          {canCancel && <CancelBookingButton bookingId={booking.id} />}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Rental &amp; Fulfillment</CardTitle>
            <CardDescription>Status: {booking.status.toUpperCase()}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted">
            <p>Pickup: {formatDateTime(booking.start_time)}</p>
            <p>Return: {formatDateTime(booking.end_time)}</p>
            <p>Method: {booking.fulfillment_type}</p>
            {booking.fulfillment_type === "delivery" ? (
              <div className="space-y-1.5 pt-1">
                <p>Delivery Address: {booking.delivery_address}</p>
                <div className="flex items-center gap-2">
                  <span>Delivery Status:</span>
                  <Badge
                    variant={
                      booking.status === "active"
                        ? "success"
                        : booking.status === "confirmed"
                        ? "info"
                        : booking.status === "pending"
                        ? "warning"
                        : booking.status === "completed"
                        ? "default"
                        : "danger"
                    }
                  >
                    {booking.status === "pending"
                      ? "Awaiting shop confirmation"
                      : booking.status === "confirmed"
                      ? "Scheduled for delivery"
                      : booking.status === "active"
                      ? "Delivered · Rental active"
                      : booking.status === "completed"
                      ? "Delivery & rental completed"
                      : "Delivery cancelled"}
                  </Badge>
                </div>
              </div>
            ) : (
              <p>
                Shop: {booking.rental_shops?.name}, {booking.rental_shops?.address_line},{" "}
                {booking.rental_shops?.city} ({booking.rental_shops?.phone})
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Price &amp; Payment</CardTitle>
            <CardDescription>
              Payment Status: <Badge variant="info">{payment?.status ?? "unpaid"}</Badge>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted">
            <p className="tabular-nums">Base Charge: {formatCurrency(booking.base_amount, booking.currency)}</p>
            <p className="tabular-nums">Delivery Fee: {formatCurrency(booking.delivery_fee, booking.currency)}</p>
            <p className="text-base font-bold text-foreground tabular-nums">
              Total: {formatCurrency(booking.total_amount, booking.currency)}
            </p>
            <p className="text-xs">Method: {payment?.payment_method ?? "pay_at_pickup"}</p>
            {payment?.gateway_order_id && (
              <p className="text-xs tabular-nums">Order ID: {payment.gateway_order_id}</p>
            )}
            {payment?.gateway_payment_id && (
              <p className="text-xs tabular-nums">Payment ID: {payment.gateway_payment_id}</p>
            )}
            {payment?.paid_at && (
              <p className="text-xs tabular-nums">Paid At: {formatDateTime(payment.paid_at)}</p>
            )}
            {payment && Number(payment.refunded_amount) > 0 && (
              <p className="text-xs font-medium text-foreground tabular-nums">
                Refunded: {formatCurrency(payment.refunded_amount, payment.currency)}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Status Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3">
            {(booking.booking_status_history ?? [])
              .sort((a, b) => a.created_at.localeCompare(b.created_at))
              .map((event) => (
                <li key={event.id} className="flex items-start justify-between gap-4 border-l-2 border-primary pl-3 text-xs">
                  <div>
                    <p className="font-semibold text-foreground">{event.to_status.toUpperCase()}</p>
                    {event.note && <p className="text-muted">{event.note}</p>}
                  </div>
                  <span className="shrink-0 text-muted tabular-nums">
                    {formatDateTime(event.created_at)}
                  </span>
                </li>
              ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
