import type { SupabaseClient } from "@supabase/supabase-js";
import type { BookingRow, PaymentRow } from "@/types/database";
import type { PaymentStatus } from "@/types/domain";
import { createRazorpayRefund } from "./razorpay";
import { ensureBookingHandoverOtp } from "@/lib/booking/handover-otp";

const TERMINAL_PAID_OR_REFUNDED = new Set<PaymentStatus>([
  "paid",
  "partially_refunded",
  "refunded",
]);

/**
 * Prevents out-of-order or stale events from regressing an already completed or refunded payment.
 */
export function canTransitionPaymentStatus(
  currentStatus: PaymentStatus,
  nextStatus: PaymentStatus
): boolean {
  if (currentStatus === nextStatus) {
    return true;
  }

  if (currentStatus === "refunded") {
    return false;
  }

  if (currentStatus === "partially_refunded") {
    return nextStatus === "refunded";
  }

  if (currentStatus === "paid") {
    return nextStatus === "partially_refunded" || nextStatus === "refunded";
  }

  if (currentStatus === "authorized") {
    return nextStatus === "paid" || nextStatus === "failed" || nextStatus === "refunded";
  }

  if (currentStatus === "initiated" || currentStatus === "unpaid" || currentStatus === "failed") {
    return nextStatus !== "unpaid";
  }

  return false;
}

/**
 * Transitions stale pending bookings whose temporary reservation hold (`expires_at <= now()`)
 * has elapsed to `expired`, releasing the vehicle slot for other customers.
 */
export async function releaseExpiredBookingHolds(
  supabaseAdmin: SupabaseClient,
  vehicleId?: string
): Promise<number> {
  const nowIso = new Date().toISOString();
  let query = supabaseAdmin
    .from("bookings")
    .select("id, customer_id, status")
    .eq("status", "pending")
    .not("expires_at", "is", null)
    .lte("expires_at", nowIso);

  if (vehicleId) {
    query = query.eq("vehicle_id", vehicleId);
  }

  const { data: expiredCandidates } = await query.returns<
    Array<{ id: string; customer_id: string; status: string }>
  >();

  if (!expiredCandidates || expiredCandidates.length === 0) {
    return 0;
  }

  let releasedCount = 0;
  for (const row of expiredCandidates) {
    const { data: updated } = await supabaseAdmin
      .from("bookings")
      .update({ status: "expired" })
      .eq("id", row.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle<{ id: string }>();

    if (updated) {
      releasedCount += 1;
      await supabaseAdmin.from("booking_status_history").insert({
        booking_id: row.id,
        from_status: "pending",
        to_status: "expired",
        changed_by: row.customer_id,
        note: "Temporary reservation hold expired before payment completion",
      });
    }
  }

  return releasedCount;
}

export interface ReconcileCapturedResult {
  payment: PaymentRow;
  bookingStatus: string;
  reconciliationOutcome:
    | "confirmed_on_time"
    | "already_paid"
    | "late_payment_confirmed"
    | "late_payment_conflict_refund_required";
  refundTriggered?: boolean;
}

/**
 * Transitions payment to `authorized` without regressing `paid` or refunded states.
 */
export async function reconcileAuthorizedPayment({
  supabaseAdmin,
  gatewayOrderId,
  gatewayPaymentId,
}: {
  supabaseAdmin: SupabaseClient;
  gatewayOrderId: string | null;
  gatewayPaymentId: string;
}): Promise<PaymentRow | null> {
  const payment = await findPaymentByGatewayRefs(supabaseAdmin, gatewayOrderId, gatewayPaymentId);
  if (!payment) return null;

  if (!canTransitionPaymentStatus(payment.status, "authorized") || TERMINAL_PAID_OR_REFUNDED.has(payment.status)) {
    return payment;
  }

  const { data: updated } = await supabaseAdmin
    .from("payments")
    .update({
      status: "authorized",
      gateway_payment_id: gatewayPaymentId,
    })
    .eq("id", payment.id)
    .select("*")
    .maybeSingle<PaymentRow>();

  return updated ?? payment;
}

/**
 * Idempotently marks a payment as `paid` and reconciles the associated booking.
 * Handles late successful payments after hold expiration without creating a double booking.
 */
export async function reconcileCapturedPayment({
  supabaseAdmin,
  paymentRecord,
  gatewayOrderId,
  gatewayPaymentId,
  source,
  autoRefundOnConflict = false,
}: {
  supabaseAdmin: SupabaseClient;
  paymentRecord?: PaymentRow;
  gatewayOrderId: string | null;
  gatewayPaymentId: string;
  source: "verify_api" | "webhook" | "admin_reconcile";
  autoRefundOnConflict?: boolean;
}): Promise<ReconcileCapturedResult | null> {
  const payment =
    paymentRecord ??
    (await findPaymentByGatewayRefs(supabaseAdmin, gatewayOrderId, gatewayPaymentId));

  if (!payment) {
    return null;
  }

  const { data: booking } = await supabaseAdmin
    .from("bookings")
    .select("*")
    .eq("id", payment.booking_id)
    .maybeSingle<BookingRow>();

  if (!booking) {
    return null;
  }

  if (TERMINAL_PAID_OR_REFUNDED.has(payment.status)) {
    return {
      payment,
      bookingStatus: booking.status,
      reconciliationOutcome: "already_paid",
    };
  }

  const nowIso = new Date().toISOString();
  const { data: updatedPayment, error: payUpdateError } = await supabaseAdmin
    .from("payments")
    .update({
      status: "paid",
      payment_method: "online",
      gateway: "razorpay",
      gateway_order_id: gatewayOrderId ?? payment.gateway_order_id,
      gateway_payment_id: gatewayPaymentId,
      paid_at: payment.paid_at ?? nowIso,
    })
    .eq("id", payment.id)
    .select("*")
    .single<PaymentRow>();

  if (payUpdateError || !updatedPayment) {
    throw new Error(payUpdateError?.message ?? "Failed to update payment record.");
  }

  // Case 1: Booking is still pending (within hold or before expiration)
  if (booking.status === "pending") {
    const isHoldExpired =
      booking.expires_at !== null && new Date(booking.expires_at).getTime() <= Date.now();

    if (!isHoldExpired) {
      const { data: confirmedBooking } = await supabaseAdmin
        .from("bookings")
        .update({
          status: "confirmed",
          confirmed_at: nowIso,
          expires_at: null,
        })
        .eq("id", booking.id)
        .eq("status", "pending")
        .select("status")
        .maybeSingle<{ status: string }>();

      if (confirmedBooking) {
        await ensureBookingHandoverOtp(supabaseAdmin, booking.id);
        await supabaseAdmin.from("booking_status_history").insert({
          booking_id: booking.id,
          from_status: "pending",
          to_status: "confirmed",
          changed_by: booking.customer_id,
          note: `Online payment captured (${source})`,
        });

        return {
          payment: updatedPayment,
          bookingStatus: "confirmed",
          reconciliationOutcome: "confirmed_on_time",
        };
      }
    }
  }

  // Case 2: Late successful payment when hold expired (or booking status became expired)
  if (booking.status === "expired" || booking.status === "pending") {
    // Check vehicle_blocks before attempting slot re-acquisition
    const { data: blocks } = await supabaseAdmin
      .from("vehicle_blocks")
      .select("id")
      .eq("vehicle_id", booking.vehicle_id)
      .lt("start_time", booking.end_time)
      .gt("end_time", booking.start_time)
      .limit(1);

    if (!blocks || blocks.length === 0) {
      // Attempt atomic update to 'confirmed' — PostgreSQL GIST exclusion constraint rejects overlaps with 23P01
      const { data: reacquired, error: reacquireError } = await supabaseAdmin
        .from("bookings")
        .update({
          status: "confirmed",
          confirmed_at: nowIso,
          expires_at: null,
        })
        .eq("id", booking.id)
        .in("status", ["expired", "pending"])
        .select("status")
        .maybeSingle<{ status: string }>();

      if (!reacquireError && reacquired) {
        await ensureBookingHandoverOtp(supabaseAdmin, booking.id);
        await supabaseAdmin.from("booking_status_history").insert({
          booking_id: booking.id,
          from_status: booking.status,
          to_status: "confirmed",
          changed_by: booking.customer_id,
          note: `Late payment captured after hold expiration; slot was still available and booking confirmed (${source})`,
        });

        return {
          payment: updatedPayment,
          bookingStatus: "confirmed",
          reconciliationOutcome: "late_payment_confirmed",
        };
      }
    }

    // Slot is no longer free (taken by another booking or maintenance block) -> NEVER double-book!
    if (booking.status === "pending") {
      await supabaseAdmin
        .from("bookings")
        .update({ status: "expired" })
        .eq("id", booking.id)
        .eq("status", "pending");
    }

    let refundTriggered = false;
    if (autoRefundOnConflict && gatewayPaymentId) {
      try {
        await createRazorpayRefund({
          paymentId: gatewayPaymentId,
          notes: {
            booking_id: booking.id,
            reason: "late_payment_slot_unavailable",
          },
        });
        refundTriggered = true;
        await supabaseAdmin
          .from("payments")
          .update({
            status: "refunded",
            refunded_amount: updatedPayment.amount,
          })
          .eq("id", updatedPayment.id);
      } catch {
        refundTriggered = false;
      }
    }

    await supabaseAdmin.from("booking_status_history").insert({
      booking_id: booking.id,
      from_status: booking.status,
      to_status: "expired",
      changed_by: booking.customer_id,
      note: refundTriggered
        ? `Late payment captured after hold expiration; slot unavailable — automatic refund initiated (${source})`
        : `Late payment captured after hold expiration; slot unavailable — refund required (${source})`,
    });

    return {
      payment: updatedPayment,
      bookingStatus: "expired",
      reconciliationOutcome: "late_payment_conflict_refund_required",
      refundTriggered,
    };
  }

  return {
    payment: updatedPayment,
    bookingStatus: booking.status,
    reconciliationOutcome: "confirmed_on_time",
  };
}

/**
 * Handles payment failure without overwriting an already completed/refunded transaction.
 */
export async function handleFailedPayment({
  supabaseAdmin,
  gatewayOrderId,
  gatewayPaymentId,
}: {
  supabaseAdmin: SupabaseClient;
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
}): Promise<PaymentRow | null> {
  const payment = await findPaymentByGatewayRefs(supabaseAdmin, gatewayOrderId, gatewayPaymentId);
  if (!payment) return null;

  if (!canTransitionPaymentStatus(payment.status, "failed") || TERMINAL_PAID_OR_REFUNDED.has(payment.status)) {
    return payment;
  }

  const { data: updated } = await supabaseAdmin
    .from("payments")
    .update({
      status: "failed",
      gateway_payment_id: gatewayPaymentId ?? payment.gateway_payment_id,
    })
    .eq("id", payment.id)
    .select("*")
    .maybeSingle<PaymentRow>();

  return updated ?? payment;
}

/**
 * Updates refunded_amount and transitions payment status to partially_refunded or refunded.
 */
export async function handleRefundProcessed({
  supabaseAdmin,
  gatewayPaymentId,
  gatewayOrderId,
  refundAmountPaise,
}: {
  supabaseAdmin: SupabaseClient;
  gatewayPaymentId: string | null;
  gatewayOrderId: string | null;
  refundAmountPaise: number;
}): Promise<PaymentRow | null> {
  const payment = await findPaymentByGatewayRefs(supabaseAdmin, gatewayOrderId, gatewayPaymentId);
  if (!payment) return null;

  const refundDeltaInr = Math.max(0, Number((refundAmountPaise / 100).toFixed(2)));
  const totalAmount = Number(payment.amount);
  const nextRefundedAmount = Math.min(
    totalAmount,
    Number((Number(payment.refunded_amount ?? 0) + refundDeltaInr).toFixed(2))
  );

  const nextStatus: PaymentStatus =
    nextRefundedAmount >= totalAmount ? "refunded" : "partially_refunded";

  if (!canTransitionPaymentStatus(payment.status, nextStatus)) {
    return payment;
  }

  const { data: updated } = await supabaseAdmin
    .from("payments")
    .update({
      status: nextStatus,
      refunded_amount: nextRefundedAmount,
    })
    .eq("id", payment.id)
    .select("*")
    .maybeSingle<PaymentRow>();

  return updated ?? payment;
}

async function findPaymentByGatewayRefs(
  supabaseAdmin: SupabaseClient,
  gatewayOrderId: string | null,
  gatewayPaymentId: string | null
): Promise<PaymentRow | null> {
  if (gatewayOrderId) {
    const { data } = await supabaseAdmin
      .from("payments")
      .select("*")
      .eq("gateway_order_id", gatewayOrderId)
      .maybeSingle<PaymentRow>();
    if (data) return data;
  }

  if (gatewayPaymentId) {
    const { data } = await supabaseAdmin
      .from("payments")
      .select("*")
      .eq("gateway_payment_id", gatewayPaymentId)
      .maybeSingle<PaymentRow>();
    if (data) return data;
  }

  return null;
}
