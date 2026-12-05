"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ProviderTransitionAction } from "@/lib/booking/state-machine";
import { cn } from "@/lib/cn";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { BookingRow } from "@/types/database";

export type ProviderBookingItem = BookingRow & {
  vehicles: { id: string; title: string; unit_identifier: string } | null;
  rental_shops: { id: string; name: string } | null;
  profiles: { id: string; full_name: string; email: string; phone: string | null } | null;
};

type StatusTab =
  | "all"
  | "pending"
  | "confirmed"
  | "out_for_delivery"
  | "active"
  | "completed"
  | "cancelled";

const statusVariant = {
  pending: "warning",
  confirmed: "success",
  out_for_delivery: "info",
  active: "accent",
  completed: "default",
  cancelled_by_customer: "default",
  cancelled_by_provider: "danger",
  cancelled_by_admin: "danger",
  no_show: "danger",
  expired: "default",
} as const;

function matchesTab(status: BookingRow["status"], tab: StatusTab): boolean {
  if (tab === "all") return true;
  if (tab === "cancelled") {
    return (
      status === "cancelled_by_customer" ||
      status === "cancelled_by_provider" ||
      status === "cancelled_by_admin" ||
      status === "no_show" ||
      status === "expired"
    );
  }
  return status === tab;
}

export function ProviderBookingsList({
  initialBookings,
  initialError = null,
}: {
  initialBookings: ProviderBookingItem[];
  initialError?: string | null;
}) {
  const router = useRouter();
  const [bookings, setBookings] = useState(initialBookings);
  const [filter, setFilter] = useState<StatusTab>("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError);
  const [noteModal, setNoteModal] = useState<{
    bookingId: string;
    action: "reject" | "cancel";
    reference: string;
  } | null>(null);
  const [noteText, setNoteText] = useState("");
  const [deliveryModal, setDeliveryModal] = useState<{
    bookingId: string;
    reference: string;
  } | null>(null);
  const [deliveryPartnerName, setDeliveryPartnerName] = useState("");
  const [deliveryPartnerPhone, setDeliveryPartnerPhone] = useState("");
  const [deliveryEtaNote, setDeliveryEtaNote] = useState("");
  const [otpModal, setOtpModal] = useState<{
    bookingId: string;
    reference: string;
    fulfillmentType: "pickup" | "delivery";
  } | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);

  const tabCounts = useMemo(() => {
    const counts: Record<StatusTab, number> = {
      all: bookings.length,
      pending: 0,
      confirmed: 0,
      out_for_delivery: 0,
      active: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const b of bookings) {
      if (b.status === "pending") counts.pending += 1;
      else if (b.status === "confirmed") counts.confirmed += 1;
      else if (b.status === "out_for_delivery") counts.out_for_delivery += 1;
      else if (b.status === "active") counts.active += 1;
      else if (b.status === "completed") counts.completed += 1;
      else counts.cancelled += 1;
    }
    return counts;
  }, [bookings]);

  const visibleBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromMs = dateFrom ? Date.parse(`${dateFrom}T00:00:00Z`) : null;
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59Z`) : null;

    return bookings.filter((b) => {
      if (!matchesTab(b.status, filter)) return false;
      if (q) {
        const ref = b.booking_reference.toLowerCase();
        const veh = (b.vehicles?.title ?? "").toLowerCase();
        const cust = `${b.profiles?.full_name ?? ""} ${b.profiles?.email ?? ""}`.toLowerCase();
        if (!ref.includes(q) && !veh.includes(q) && !cust.includes(q)) return false;
      }
      if (fromMs !== null && Date.parse(b.end_time) < fromMs) return false;
      if (toMs !== null && Date.parse(b.start_time) > toMs) return false;
      return true;
    });
  }, [bookings, filter, search, dateFrom, dateTo]);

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

  async function submitOutForDelivery() {
    if (!deliveryModal) return;
    setModalError(null);
    setError(null);
    setBusyId(deliveryModal.bookingId);
    try {
      const res = await fetch(
        `/api/provider/bookings/${deliveryModal.bookingId}/out-for-delivery`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            delivery_partner_name: deliveryPartnerName,
            delivery_partner_phone: deliveryPartnerPhone,
            delivery_eta_note: deliveryEtaNote,
          }),
        }
      );

      const data = (await res.json()) as {
        booking?: BookingRow;
        error?: { message?: string };
      };

      if (!res.ok || !data.booking) {
        setModalError(data.error?.message ?? "Failed to mark booking out for delivery.");
        return;
      }

      setBookings((prev) =>
        prev.map((b) => (b.id === deliveryModal.bookingId ? { ...b, ...data.booking! } : b))
      );
      setDeliveryModal(null);
      setDeliveryPartnerName("");
      setDeliveryPartnerPhone("");
      setDeliveryEtaNote("");
      setModalError(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function submitVerifyHandover() {
    if (!otpModal) return;
    setModalError(null);
    setError(null);
    setBusyId(otpModal.bookingId);
    try {
      const res = await fetch(`/api/provider/bookings/${otpModal.bookingId}/verify-handover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: otpCode.trim() }),
      });

      const data = (await res.json()) as {
        booking?: BookingRow;
        error?: { message?: string };
      };

      if (!res.ok || !data.booking) {
        setModalError(data.error?.message ?? "Failed to verify handover OTP.");
        return;
      }

      setBookings((prev) =>
        prev.map((b) => (b.id === otpModal.bookingId ? { ...b, ...data.booking! } : b))
      );
      setOtpModal(null);
      setOtpCode("");
      setModalError(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const tabs: Array<{ key: StatusTab; label: string }> = [
    { key: "all", label: `All (${tabCounts.all})` },
    { key: "pending", label: `Pending (${tabCounts.pending})` },
    { key: "confirmed", label: `Confirmed (${tabCounts.confirmed})` },
    { key: "out_for_delivery", label: `Out for Delivery (${tabCounts.out_for_delivery})` },
    { key: "active", label: `Active (${tabCounts.active})` },
    { key: "completed", label: `Completed (${tabCounts.completed})` },
    { key: "cancelled", label: `Cancelled (${tabCounts.cancelled})` },
  ];

  return (
    <div className="space-y-4">
      {/* Status Tabs */}
      <div
        role="tablist"
        aria-label="Booking status filters"
        className="flex items-center gap-1.5 overflow-x-auto border-b border-border pb-3"
      >
        {tabs.map((tab) => {
          const isActive = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setFilter(tab.key)}
              className={cn(
                "whitespace-nowrap rounded-[6px] px-3 py-1.5 text-[13px] font-medium transition-colors duration-[120ms]",
                isActive
                  ? "bg-accent text-on-accent"
                  : "border border-border bg-surface text-muted hover:bg-surface-low hover:text-foreground lg:border-transparent lg:bg-transparent"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search & Date Range Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-3.5">
        <div className="relative min-w-56 flex-1">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by reference, vehicle, or customer..."
            aria-label="Search bookings"
            className="h-9 w-full rounded-[6px] border border-border bg-surface pl-9 pr-3 text-sm text-foreground placeholder:text-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label htmlFor="booking-date-from" className="font-medium text-muted">
            From
          </label>
          <input
            id="booking-date-from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 rounded-[6px] border border-border bg-surface px-2.5 text-xs tabular-nums text-foreground"
          />
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label htmlFor="booking-date-to" className="font-medium text-muted">
            To
          </label>
          <input
            id="booking-date-to"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 rounded-[6px] border border-border bg-surface px-2.5 text-xs tabular-nums text-foreground"
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger-container p-3.5 text-sm text-on-danger-container"
        >
          {error}
        </p>
      )}

      {visibleBookings.length === 0 ? (
        <EmptyState
          title="No bookings found"
          description="Incoming customer bookings matching your selected filters will appear here."
          action={
            filter !== "all" || search || dateFrom || dateTo ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFilter("all");
                  setSearch("");
                  setDateFrom("");
                  setDateTo("");
                }}
              >
                Reset filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Desktop Data Table */}
          <section className="hidden overflow-hidden rounded-lg border border-border bg-surface lg:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-border bg-surface-low text-xs font-medium text-muted">
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-3 py-3">Vehicle</th>
                    <th className="px-3 py-3">Customer</th>
                    <th className="px-3 py-3">Rental Window</th>
                    <th className="px-3 py-3">Fulfillment</th>
                    <th className="px-3 py-3 text-right">Total</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleBookings.map((b) => (
                    <tr
                      key={b.id}
                      className="transition-colors duration-[120ms] hover:bg-surface-low/60"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-[13px] font-semibold tabular-nums text-foreground">
                        {b.booking_reference}
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-[13px] font-medium text-foreground">
                          {b.vehicles?.title ?? "Vehicle"}
                        </p>
                        <p className="text-xs text-muted">
                          {b.rental_shops?.name ?? "Shop"} · {b.vehicles?.unit_identifier}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-[13px] font-medium text-foreground">
                          {b.profiles?.full_name || b.profiles?.email || "Customer"}
                        </p>
                        {b.profiles?.phone && (
                          <p className="text-xs tabular-nums text-muted">{b.profiles.phone}</p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs tabular-nums text-muted">
                        <p className="text-foreground">{formatDateTime(b.start_time)}</p>
                        <p>→ {formatDateTime(b.end_time)}</p>
                      </td>
                      <td className="px-3 py-3 text-xs capitalize text-muted">
                        <p className="font-medium text-foreground">{b.fulfillment_type}</p>
                        {b.fulfillment_type === "delivery" && b.delivery_address && (
                          <p className="max-w-[180px] truncate" title={b.delivery_address}>
                            {b.delivery_address}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right text-[13px] font-semibold tabular-nums text-foreground">
                        {formatCurrency(b.total_amount, b.currency)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <Badge variant={statusVariant[b.status]}>{b.status.toUpperCase()}</Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {b.status === "pending" && (
                            <>
                              <Button
                                variant="accent"
                                size="sm"
                                isLoading={busyId === b.id}
                                onClick={() => runTransition(b.id, "confirm")}
                              >
                                Accept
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
                              {b.fulfillment_type === "delivery" ? (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  isLoading={busyId === b.id}
                                  onClick={() => {
                                    setModalError(null);
                                    setDeliveryModal({
                                      bookingId: b.id,
                                      reference: b.booking_reference,
                                    });
                                  }}
                                >
                                  Out for Delivery
                                </Button>
                              ) : (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  isLoading={busyId === b.id}
                                  onClick={() => {
                                    setModalError(null);
                                    setOtpCode("");
                                    setOtpModal({
                                      bookingId: b.id,
                                      reference: b.booking_reference,
                                      fulfillmentType: "pickup",
                                    });
                                  }}
                                >
                                  Verify Handover OTP
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                isLoading={busyId === b.id}
                                onClick={() => runTransition(b.id, "no_show")}
                              >
                                No-Show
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
                          {b.status === "out_for_delivery" && (
                            <Button
                              variant="primary"
                              size="sm"
                              isLoading={busyId === b.id}
                              onClick={() => {
                                setModalError(null);
                                setOtpCode("");
                                setOtpModal({
                                  bookingId: b.id,
                                  reference: b.booking_reference,
                                  fulfillmentType: "delivery",
                                });
                              }}
                            >
                              Verify Handover OTP &amp; Start
                            </Button>
                          )}
                          {b.status === "out_for_delivery" && (
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={busyId === b.id}
                        onClick={() => {
                          setModalError(null);
                          setOtpCode("");
                          setOtpModal({
                            bookingId: b.id,
                            reference: b.booking_reference,
                            fulfillmentType: "delivery",
                          });
                        }}
                      >
                        Verify Handover OTP &amp; Start
                      </Button>
                    )}
                    {b.status === "active" && (
                            <Button
                              variant="primary"
                              size="sm"
                              isLoading={busyId === b.id}
                              onClick={() => runTransition(b.id, "complete")}
                            >
                              Complete
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Mobile Booking Cards */}
          <section className="space-y-3 lg:hidden">
            {visibleBookings.map((b) => (
              <article
                key={b.id}
                className="space-y-3 rounded-lg border border-border bg-surface p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold tabular-nums text-foreground">
                    {b.booking_reference}
                  </span>
                  <Badge variant={statusVariant[b.status]}>{b.status.toUpperCase()}</Badge>
                </div>

                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    {b.vehicles?.title ?? "Vehicle"} ({b.vehicles?.unit_identifier})
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {b.profiles?.full_name || b.profiles?.email || "Customer"}
                    {b.profiles?.phone ? ` (${b.profiles.phone})` : ""} · {b.fulfillment_type}
                  </p>
                  <p className="mt-1 text-xs tabular-nums text-foreground">
                    {formatDateTime(b.start_time)} → {formatDateTime(b.end_time)}
                  </p>
                  {b.fulfillment_type === "delivery" && b.delivery_address && (
                    <p className="mt-1 text-xs text-muted">Delivery: {b.delivery_address}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                  <span className="text-sm font-semibold tabular-nums text-foreground">
                    {formatCurrency(b.total_amount, b.currency)}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {b.status === "pending" && (
                      <>
                        <Button
                          variant="accent"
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
                        {b.fulfillment_type === "delivery" ? (
                          <Button
                            variant="primary"
                            size="sm"
                            isLoading={busyId === b.id}
                            onClick={() => {
                              setModalError(null);
                              setDeliveryModal({
                                bookingId: b.id,
                                reference: b.booking_reference,
                              });
                            }}
                          >
                            Mark Out for Delivery
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            isLoading={busyId === b.id}
                            onClick={() => {
                              setModalError(null);
                              setOtpCode("");
                              setOtpModal({
                                bookingId: b.id,
                                reference: b.booking_reference,
                                fulfillmentType: "pickup",
                              });
                            }}
                          >
                            Verify Handover OTP
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          isLoading={busyId === b.id}
                          onClick={() => runTransition(b.id, "no_show")}
                        >
                          No-Show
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
                    {b.status === "out_for_delivery" && (
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={busyId === b.id}
                        onClick={() => {
                          setModalError(null);
                          setOtpCode("");
                          setOtpModal({
                            bookingId: b.id,
                            reference: b.booking_reference,
                            fulfillmentType: "delivery",
                          });
                        }}
                      >
                        Verify Handover OTP &amp; Start
                      </Button>
                    )}
                    {b.status === "active" && (
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={busyId === b.id}
                        onClick={() => runTransition(b.id, "complete")}
                      >
                        Mark Returned &amp; Complete
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </section>
        </>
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

      <Dialog
        open={Boolean(deliveryModal)}
        onClose={() => {
          setDeliveryModal(null);
          setModalError(null);
        }}
        title={`Mark ${deliveryModal?.reference ?? "Booking"} Out for Delivery`}
        description="Optional: add delivery partner details and ETA for the customer."
      >
        <div className="space-y-4">
          {modalError && (
            <p
              role="alert"
              className="rounded-md border border-danger/30 bg-danger-container p-2.5 text-xs text-on-danger-container"
            >
              {modalError}
            </p>
          )}
          <Input
            label="Delivery Partner Name (Optional)"
            value={deliveryPartnerName}
            onChange={(e) => setDeliveryPartnerName(e.target.value)}
            placeholder="e.g., Arjun Kumar"
          />
          <Input
            label="Delivery Partner Phone (Optional)"
            value={deliveryPartnerPhone}
            onChange={(e) => setDeliveryPartnerPhone(e.target.value)}
            placeholder="e.g., +91 98765 43210"
          />
          <Input
            label="ETA / Note (Optional)"
            value={deliveryEtaNote}
            onChange={(e) => setDeliveryEtaNote(e.target.value)}
            placeholder="e.g., Arriving in ~25 mins"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setDeliveryModal(null);
                setModalError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              isLoading={busyId === deliveryModal?.bookingId}
              onClick={submitOutForDelivery}
            >
              Confirm Out for Delivery
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(otpModal)}
        onClose={() => {
          setOtpModal(null);
          setOtpCode("");
          setModalError(null);
        }}
        title={`Verify Handover OTP — ${otpModal?.reference ?? "Booking"}`}
        description={
          otpModal?.fulfillmentType === "delivery"
            ? "Enter the 6-digit handover OTP from the customer upon vehicle delivery."
            : "Enter the 6-digit handover OTP from the customer at shop pickup."
        }
      >
        <div className="space-y-4">
          {modalError && (
            <p
              role="alert"
              className="rounded-md border border-danger/30 bg-danger-container p-2.5 text-xs text-on-danger-container"
            >
              {modalError}
            </p>
          )}
          <Input
            label="6-Digit Handover OTP"
            required
            inputMode="numeric"
            maxLength={6}
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setOtpModal(null);
                setOtpCode("");
                setModalError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={otpCode.length !== 6}
              isLoading={busyId === otpModal?.bookingId}
              onClick={submitVerifyHandover}
            >
              Verify &amp; Start Rental
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
