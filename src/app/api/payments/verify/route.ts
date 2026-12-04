import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { reconcileCapturedPayment } from "@/lib/payments/payment-service";
import { verifyRazorpayCheckoutSignature } from "@/lib/payments/razorpay";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { PaymentRow } from "@/types/database";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/payments/verify
 * Verifies Razorpay Checkout signature server-side before marking payment paid.
 */
export async function POST(request: Request) {
  const auth = await requireApiAuth("customer");
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const bookingId = typeof body.booking_id === "string" ? body.booking_id.trim() : "";
  const orderId = typeof body.razorpay_order_id === "string" ? body.razorpay_order_id.trim() : "";
  const paymentId =
    typeof body.razorpay_payment_id === "string" ? body.razorpay_payment_id.trim() : "";
  const signature =
    typeof body.razorpay_signature === "string" ? body.razorpay_signature.trim() : "";

  if (!UUID_REGEX.test(bookingId) || !orderId || !paymentId || !signature) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message:
            "booking_id, razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.",
        },
      },
      { status: 400 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const { data: payment, error: paymentError } = await adminClient
    .from("payments")
    .select("*")
    .eq("booking_id", bookingId)
    .eq("customer_id", auth.ctx.userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<PaymentRow>();

  if (paymentError || !payment) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Payment record not found for booking." } },
      { status: 404 }
    );
  }

  if (payment.gateway_order_id !== orderId) {
    return NextResponse.json(
      {
        error: {
          code: "ORDER_MISMATCH",
          message: "Order ID does not match the payment order for this booking.",
        },
      },
      { status: 400 }
    );
  }

  const isSignatureValid = verifyRazorpayCheckoutSignature({
    orderId,
    paymentId,
    signature,
  });

  if (!isSignatureValid) {
    return NextResponse.json(
      { error: { code: "INVALID_SIGNATURE", message: "Invalid Razorpay payment signature." } },
      { status: 400 }
    );
  }

  const result = await reconcileCapturedPayment({
    supabaseAdmin: adminClient,
    paymentRecord: payment,
    gatewayOrderId: orderId,
    gatewayPaymentId: paymentId,
    source: "verify_api",
    autoRefundOnConflict: true,
  });

  if (!result) {
    return NextResponse.json(
      { error: { code: "RECONCILE_FAILED", message: "Unable to reconcile payment." } },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    payment: result.payment,
    booking_status: result.bookingStatus,
    reconciliation_outcome: result.reconciliationOutcome,
  });
}
