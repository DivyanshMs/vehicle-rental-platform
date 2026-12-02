"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ProviderTransitionAction } from "@/lib/booking/state-machine";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { BookingRow } from "@/types/database";

export type ProviderBookingItem = BookingRow & {
  vehicles: { id: string; title: string; unit_identifier: string } | null;
  rental_shops: { id: string; name: string } | null;
  profiles: { id: string; full_name: string; email: string; phone: string | null } | null;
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

export function ProviderBookingsList({ initialBookings }: { initialBookings: ProviderBookingItem[] }) {
  const router = useRouter();
  const [bookings, setBookings] = useState(initialBookings);
  const [filter, setFilter] = useState<string>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noteModal, setNoteModal] = useState<{
    bookingId: string;
    action: "reject" | "cancel";
    reference: string;
  } | null>(null);
  const [noteText, setNoteText] = useState("");

  const visibleBookings =
    filter === "all" ? bookings : bookings.filter((b) => b.status === filter);

  async function runTransition(bookingId: string, action: ProviderTransitionAction, note?: string) {
    setError(null);
    setBusyId(bookingId);
    try {
      const res = await fetch(`/api/provider/bookings/${bookingId}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      });

      const data = (await res.json()) as {
        booking?: BookingRow;
        error?: { message?: string };
      };

      if (!res.ok || !data.booking) {
        setError(data.error?.message ?? "Failed to update booking.");
        return;
      }

      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, ...data.booking! } : b))
      );
      setNoteModal(null);
      setNoteText("");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(["all", "pending", "confirmed", "active", "completed"] as const).map((tab) => (
          <Button
            key={tab}
            variant={filter === tab ? "primary" : "outline"}
            size="sm"
            onClick={() => setFilter(tab)}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </Button>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-danger">
          {error}
        </p>
      )}

      {visibleBookings.length === 0 ? (
        <EmptyState
          title="No bookings found"
          description="Incoming customer bookings for your shops will appear here."
        />
      ) : (
        <div className="space-y-4">
          {visibleBookings.map((b) => (
            <Card key={b.id}>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle>
                    {b.booking_reference} · {b.vehicles?.title} ({b.vehicles?.unit_identifier})
                  </CardTitle>
                  <CardDescription>
                    Shop: {b.rental_shops?.name ?? "Rental Shop"} · Customer:{" "}
                    {b.profiles?.full_name || b.profiles?.email || "Customer"}
                    {b.profiles?.phone ? ` (${b.profiles.phone})` : ""}
                  </CardDescription>
                </div>
                <Badge variant={statusVariant[b.status]}>{b.status.toUpperCase()}</Badge>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted">
                <div className="grid gap-1 text-xs sm:grid-cols-2">
                  <p>
                    Window: {formatDateTime(b.start_time)} → {formatDateTime(b.end_time)}
                  </p>
                  <p>
                    Total: {formatCurrency(b.total_amount, b.currency)} · {b.fulfillment_type}
                  </p>
                  {b.fulfillment_type === "delivery" && (
                    <p className="sm:col-span-2">Delivery Address: {b.delivery_address}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {b.status === "pending" && (
                    <>
                      <Button
                        size="sm"
                        isLoading={busyId === b.id}
                        onClick={() => runTransition(b.id, "confirm")}
                      >
                        Accept Booking
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setNoteModal({
                            bookingId: b.id,
                            action: "reject",
                            reference: b.booking_reference,
                          })
                        }
                      >
                        Reject
                      </Button>
                    </>
                  )}
                  {b.status === "confirmed" && (
                    <>
                      <Button
                        size="sm"
                        isLoading={busyId === b.id}
                        onClick={() => runTransition(b.id, "start")}
                      >
                        Handover / Start Rental
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        isLoading={busyId === b.id}
                        onClick={() => runTransition(b.id, "no_show")}
                      >
                        Mark No-Show
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() =>
                          setNoteModal({
                            bookingId: b.id,
                            action: "cancel",
                            reference: b.booking_reference,
                          })
                        }
                      >
                        Cancel
                      </Button>
                    </>
                  )}
                  {b.status === "active" && (
                    <Button
                      size="sm"
                      isLoading={busyId === b.id}
                      onClick={() => runTransition(b.id, "complete")}
                    >
                      Mark Returned &amp; Complete
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(noteModal)}
        onClose={() => {
          setNoteModal(null);
          setNoteText("");
        }}
        title={
          noteModal?.action === "reject"
            ? `Reject ${noteModal.reference}`
            : `Cancel ${noteModal?.reference ?? "Booking"}`
        }
        description="Provide a reason for the customer and booking audit log."
      >
        <div className="space-y-4">
          <Input
            label="Reason"
            required
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Vehicle unavailable due to unexpected maintenance..."
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setNoteModal(null);
                setNoteText("");
              }}
            >
              Close
            </Button>
            <Button
              variant="danger"
              disabled={!noteText.trim() || !noteModal}
              isLoading={busyId === noteModal?.bookingId}
              onClick={() => {
                if (noteModal) {
                  runTransition(noteModal.bookingId, noteModal.action, noteText);
                }
              }}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
