import { NextResponse } from "next/server";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireApiAuth } from "@/lib/auth/session";
import { createRazorpayRefund } from "@/lib/payments/razorpay";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { PaymentRow } from "@/types/database";

/**
 * POST /api/admin/payments/[paymentId]/refund
 * Processes a partial or full administrative refund and records an immutable audit log.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ paymentId: string }> }
) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { paymentId } = await params;

  let body: { refund_amount?: unknown; reason?: unknown; trigger_gateway?: unknown };
  try {
    body = (await request.json()) as {
      refund_amount?: unknown;
      reason?: unknown;
      trigger_gateway?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const refundAmount = Number(body.refund_amount);
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "refund_amount must be greater than 0." } },
      { status: 400 }
    );
  }
  if (!reason) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "A refund reason is required." } },
      { status: 400 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const { data: payment, error: fetchError } = await adminClient
    .from("payments")
    .select("*")
    .eq("id", paymentId)
    .maybeSingle<PaymentRow>();

  if (fetchError) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: fetchError.message } }, { status: 400 });
  }
  if (!payment) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Payment record not found." } }, { status: 404 });
  }

  if (payment.status !== "paid" && payment.status !== "partially_refunded") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_STATE",
          message: `Cannot refund payment in status '${payment.status}'.`,
        },
      },
      { status: 409 }
    );
  }

  const totalAmount = Number(payment.amount);
  const alreadyRefunded = Number(payment.refunded_amount ?? 0);
  const remaining = Number((totalAmount - alreadyRefunded).toFixed(2));

  if (refundAmount > remaining) {
    return NextResponse.json(
      {
        error: {
          code: "REFUND_EXCEEDS_BALANCE",
          message: `Refund amount (${refundAmount}) exceeds remaining refundable balance (${remaining}).`,
        },
      },
      { status: 400 }
    );
  }

  let gatewayRefundId: string | null = null;
  if (
    body.trigger_gateway === true &&
    payment.gateway_payment_id &&
    payment.gateway_payment_id.startsWith("pay_") &&
    process.env.RAZORPAY_KEY_ID &&
    process.env.RAZORPAY_KEY_SECRET
  ) {
    try {
      const rzpRefund = await createRazorpayRefund({
        paymentId: payment.gateway_payment_id,
        amountPaise: Math.round(refundAmount * 100),
        notes: { booking_id: payment.booking_id, reason },
      });
      gatewayRefundId = rzpRefund.id;
    } catch (err) {
      return NextResponse.json(
        {
          error: {
            code: "GATEWAY_REFUND_FAILED",
            message: err instanceof Error ? err.message : "Razorpay refund failed.",
          },
        },
        { status: 502 }
      );
    }
  }

  const nextRefundedAmount = Number((alreadyRefunded + refundAmount).toFixed(2));
  const nextStatus = nextRefundedAmount >= totalAmount ? "refunded" : "partially_refunded";

  const { data: updated, error: updateError } = await adminClient
    .from("payments")
    .update({
      refunded_amount: nextRefundedAmount,
      status: nextStatus,
    })
    .eq("id", payment.id)
    .select("*")
    .single<PaymentRow>();

  if (updateError || !updated) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: updateError?.message ?? "Failed to update payment." } },
      { status: 400 }
    );
  }

  await recordAdminAudit(adminClient, {
    actorId: auth.ctx.userId,
    action: nextStatus === "refunded" ? "payment.refunded" : "payment.partially_refunded",
    entityType: "payment",
    entityId: payment.id,
    metadata: {
      booking_id: payment.booking_id,
      refund_amount: refundAmount,
      total_refunded_amount: nextRefundedAmount,
      previous_status: payment.status,
      next_status: nextStatus,
      gateway_refund_id: gatewayRefundId,
      reason,
    },
  });

  return NextResponse.json({ payment: updated, gateway_refund_id: gatewayRefundId });
}
