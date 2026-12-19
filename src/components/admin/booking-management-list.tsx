"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { isTerminalBookingStatus } from "@/lib/booking/state-machine";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { BookingRow } from "@/types/database";

export type AdminBookingItem = BookingRow & {
  vehicles: { id: string; title: string; unit_identifier: string } | null;
  rental_shops: { id: string; name: string; city: string } | null;
  profiles: { id: string; full_name: string; email: string } | null;
};

export function BookingManagementList({ initialBookings }: { initialBookings: AdminBookingItem[] }) {
  const router = useRouter();
  const [bookings, setBookings] = useState(initialBookings);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AdminBookingItem | null>(null);
  const [reason, setReason] = useState("");

  async function handleAdminCancel() {
    if (!cancelTarget) return;
    setError(null);
    setBusyId(cancelTarget.id);
    try {
      const res = await fetch(`/api/admin/bookings/${cancelTarget.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!res.ok || !data.booking) {
        setError(data.error?.message ?? "Failed to cancel booking.");
        return;
      }
      setBookings((prev) =>
        prev.map((b) => (b.id === cancelTarget.id ? { ...b, status: data.booking.status } : b))
      );
      setCancelTarget(null);
      setReason("");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-[6px] bg-danger-container p-3 text-sm text-on-danger-container">
          {error}
        </p>
      )}

      {bookings.length === 0 ? (
        <EmptyState title="No bookings yet" description="Marketplace reservations will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-low text-xs font-medium text-muted">
                <th className="px-4 py-3">Reference</th>
                <th className="px-3 py-3">Customer</th>
                <th className="px-3 py-3">Vehicle / Shop</th>
                <th className="px-3 py-3">Window</th>
                <th className="px-3 py-3">Total</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {bookings.map((b) => (
                <tr key={b.id} className="hover:bg-surface-low/50">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold tabular-slashed text-foreground">
                    {b.booking_reference}
                  </td>
                  <td className="px-3 py-3 text-xs">
                    <p className="font-medium text-foreground">{b.profiles?.full_name || "Customer"}</p>
                    <p className="text-muted">{b.profiles?.email}</p>
                  </td>
                  <td className="px-3 py-3 text-xs text-muted">
                    <p className="font-medium text-foreground">{b.vehicles?.title ?? "Vehicle"}</p>
                    <p>{b.rental_shops?.name ?? "Shop"}</p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs tabular-nums text-muted">
                    <p>{formatDateTime(b.start_time)}</p>
                    <p>&rarr; {formatDateTime(b.end_time)}</p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold tabular-nums text-foreground">
                    {formatCurrency(b.total_amount, b.currency)}
                  </td>
                  <td className="px-3 py-3">
                    <Badge
                      variant={
                        b.status === "confirmed" || b.status === "active"
                          ? "success"
                          : b.status === "pending"
                          ? "warning"
                          : b.status.startsWith("cancelled")
                          ? "danger"
                          : "default"
                      }
                    >
                      {b.status.replaceAll("_", " ")}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!isTerminalBookingStatus(b.status) && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setCancelTarget(b);
                          setReason("");
                        }}
                      >
                        Cancel Booking
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={`Cancel ${cancelTarget?.booking_reference ?? "booking"}`}
        description="Administrative cancellation releases the vehicle slot immediately and records an audit log."
      >
        <div className="space-y-4">
          <Input
            label="Cancellation reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Safety concern or dispute resolution"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setCancelTarget(null)}>
              Close
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={busyId === cancelTarget?.id}
              disabled={reason.trim().length === 0}
              onClick={handleAdminCancel}
            >
              Confirm Cancellation
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
