import type { BookingStatus } from "@/types/domain";

export type BookingActor = "customer" | "provider" | "admin";
export type ProviderTransitionAction = "confirm" | "reject" | "start" | "complete" | "no_show" | "cancel";

const TERMINAL_STATUSES = new Set<BookingStatus>([
  "completed",
  "cancelled_by_customer",
  "cancelled_by_provider",
  "cancelled_by_admin",
  "no_show",
  "expired",
]);

/**
 * Returns true if the booking status is terminal and cannot transition further.
 */
export function isTerminalBookingStatus(status: BookingStatus): boolean {
  return TERMINAL_STATUSES.has(status);
}

/**
 * Resolves and validates a provider booking transition action against current status.
 */
export function resolveProviderTransition(
  currentStatus: BookingStatus,
  action: ProviderTransitionAction
): { ok: true; nextStatus: BookingStatus } | { ok: false; message: string } {
  if (isTerminalBookingStatus(currentStatus)) {
    return { ok: false, message: `Booking is already in terminal status '${currentStatus}'.` };
  }

  switch (action) {
    case "confirm":
      if (currentStatus !== "pending") {
        return { ok: false, message: "Only pending bookings can be confirmed." };
      }
      return { ok: true, nextStatus: "confirmed" };

    case "reject":
      if (currentStatus !== "pending") {
        return { ok: false, message: "Only pending bookings can be rejected." };
      }
      return { ok: true, nextStatus: "cancelled_by_provider" };

    case "start":
      return {
        ok: false,
        message: "Handover OTP verification is required to mark a booking active.",
      };

    case "complete":
      if (currentStatus !== "active") {
        return { ok: false, message: "Only active bookings can be marked completed." };
      }
      return { ok: true, nextStatus: "completed" };

    case "no_show":
      if (currentStatus !== "confirmed") {
        return { ok: false, message: "Only confirmed bookings can be marked no_show." };
      }
      return { ok: true, nextStatus: "no_show" };

    case "cancel":
      if (currentStatus !== "confirmed") {
        return { ok: false, message: "Only confirmed bookings can be cancelled by provider (use reject for pending)." };
      }
      return { ok: true, nextStatus: "cancelled_by_provider" };
  }
}

/**
 * Evaluates customer cancellation eligibility and policy tier (>= 24h free cancellation).
 */
export function evaluateCustomerCancellation(
  currentStatus: BookingStatus,
  startTimeIso: string,
  nowMs = Date.now()
):
  | { ok: true; nextStatus: "cancelled_by_customer"; policyTier: "free_cancellation" | "late_cancellation" }
  | { ok: false; message: string } {
  if (currentStatus === "out_for_delivery") {
    return {
      ok: false,
      message: "Booking is already out for delivery and cannot be cancelled online.",
    };
  }
  if (currentStatus !== "pending" && currentStatus !== "confirmed") {
    return {
      ok: false,
      message: `Cannot cancel booking in '${currentStatus}' status.`,
    };
  }

  const startMs = Date.parse(startTimeIso);
  const hoursUntilStart = (startMs - nowMs) / 3_600_000;
  const policyTier = hoursUntilStart >= 24 ? "free_cancellation" : "late_cancellation";

  return {
    ok: true,
    nextStatus: "cancelled_by_customer",
    policyTier,
  };
}
