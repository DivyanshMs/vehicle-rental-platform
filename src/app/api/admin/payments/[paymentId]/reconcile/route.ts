import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import {
  handleFailedPayment,
  handleRefundProcessed,
  reconcileCapturedPayment,
} from "@/lib/payments/payment-service";
import { fetchRazorpayOrderPayments } from "@/lib/payments/razorpay";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { PaymentRow } from "@/types/database";

/**
 * POST /api/admin/payments/[paymentId]/reconcile
 * Admin on-demand reconciliation against Razorpay Orders/Payments API.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ paymentId: string }> }
) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { paymentId } = await params;
  const adminClient = createSupabaseAdminClient();

  const { data: payment, error: fetchError } = await adminClient
    .from("payments")
    .select("*")
    .eq("id", paymentId)
    .maybeSingle<PaymentRow>();

  if (fetchError || !payment) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Payment record not found." } },
      { status: 404 }
    );
  }

  if (!payment.gateway_order_id) {
    return NextResponse.json(
      {
        error: {
          code: "NO_GATEWAY_ORDER",
          message: "Payment does not have a Razorpay gateway_order_id to reconcile.",
        },
      },
      { status: 400 }
    );
  }

  try {
    const { items } = await fetchRazorpayOrderPayments(payment.gateway_order_id);
    const captured = items.find((p) => p.status === "captured" || p.status === "refunded");

    if (captured) {
      const reconciled = await reconcileCapturedPayment({
        supabaseAdmin: adminClient,
        paymentRecord: payment,
        gatewayOrderId: payment.gateway_order_id,
        gatewayPaymentId: captured.id,
        source: "admin_reconcile",
        autoRefundOnConflict: false,
      });

      if (captured.amount_refunded > 0) {
        await handleRefundProcessed({
          supabaseAdmin: adminClient,
          gatewayPaymentId: captured.id,
          gatewayOrderId: payment.gateway_order_id,
          refundAmountPaise: captured.amount_refunded - Math.round(Number(payment.refunded_amount) * 100),
        });
      }

      return NextResponse.json({ ok: true, reconciled });
    }

    const failed = items.find((p) => p.status === "failed");
    if (failed) {
      const updated = await handleFailedPayment({
        supabaseAdmin: adminClient,
        gatewayOrderId: payment.gateway_order_id,
        gatewayPaymentId: failed.id,
      });
      return NextResponse.json({ ok: true, payment: updated });
    }

    return NextResponse.json({
      ok: true,
      payment,
      message: "No captured or failed payment found on Razorpay yet.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: {
          code: "RECONCILE_ERROR",
          message: err instanceof Error ? err.message : "Razorpay reconciliation failed.",
        },
      },
      { status: 502 }
    );
  }
}
