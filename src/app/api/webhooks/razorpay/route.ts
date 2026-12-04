import { NextResponse } from "next/server";
import {
  handleFailedPayment,
  handleRefundProcessed,
  reconcileAuthorizedPayment,
  reconcileCapturedPayment,
} from "@/lib/payments/payment-service";
import { verifyRazorpayWebhookSignature } from "@/lib/payments/razorpay";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string | null;
        amount?: number;
        status?: string;
        error_description?: string | null;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
        status?: string;
      };
    };
  };
}

/**
 * POST /api/webhooks/razorpay
 * Verifies X-Razorpay-Signature against raw request body, deduplicates via payment_webhook_events,
 * and processes payment/refund events idempotently without regressing completed states.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";

  if (!verifyRazorpayWebhookSignature({ rawBody, signature })) {
    return NextResponse.json(
      { error: { code: "INVALID_WEBHOOK_SIGNATURE", message: "Invalid X-Razorpay-Signature." } },
      { status: 401 }
    );
  }

  let parsed: RazorpayWebhookPayload;
  try {
    parsed = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed webhook JSON." } },
      { status: 400 }
    );
  }

  const eventType = parsed.event ?? "unknown";
  const paymentEntity = parsed.payload?.payment?.entity;
  const refundEntity = parsed.payload?.refund?.entity;

  const gatewayPaymentId =
    paymentEntity?.id ?? refundEntity?.payment_id ?? null;
  const gatewayOrderId = paymentEntity?.order_id ?? null;

  const headerEventId = request.headers.get("x-razorpay-event-id");
  const fallbackEntityId = refundEntity?.id ?? gatewayPaymentId ?? gatewayOrderId ?? "unknown";
  const eventId = headerEventId?.trim() || `${eventType}:${fallbackEntityId}`;

  const adminClient = createSupabaseAdminClient();

  // Deduplicate via UNIQUE (gateway, event_id)
  const { error: insertEventError } = await adminClient
    .from("payment_webhook_events")
    .insert({
      gateway: "razorpay",
      event_id: eventId,
      event_type: eventType,
      gateway_order_id: gatewayOrderId,
      gateway_payment_id: gatewayPaymentId,
      payload: parsed as Record<string, unknown>,
      processing_status: "received",
    });

  if (insertEventError) {
    if (insertEventError.code === "23505") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    return NextResponse.json(
      { error: { code: "WEBHOOK_LOG_ERROR", message: insertEventError.message } },
      { status: 500 }
    );
  }

  try {
    if (eventType === "payment.authorized" && gatewayPaymentId) {
      await reconcileAuthorizedPayment({
        supabaseAdmin: adminClient,
        gatewayOrderId,
        gatewayPaymentId,
      });
    } else if (eventType === "payment.captured" && gatewayPaymentId) {
      await reconcileCapturedPayment({
        supabaseAdmin: adminClient,
        gatewayOrderId,
        gatewayPaymentId,
        source: "webhook",
        autoRefundOnConflict: true,
      });
    } else if (eventType === "payment.failed") {
      await handleFailedPayment({
        supabaseAdmin: adminClient,
        gatewayOrderId,
        gatewayPaymentId,
      });
    } else if (
      (eventType === "refund.processed" || eventType === "refund.created") &&
      refundEntity
    ) {
      await handleRefundProcessed({
        supabaseAdmin: adminClient,
        gatewayPaymentId,
        gatewayOrderId,
        refundAmountPaise: Number(refundEntity.amount ?? 0),
      });
    }

    await adminClient
      .from("payment_webhook_events")
      .update({ processing_status: "processed" })
      .eq("gateway", "razorpay")
      .eq("event_id", eventId);

    return NextResponse.json({ ok: true, event_id: eventId, event_type: eventType });
  } catch (err) {
    await adminClient
      .from("payment_webhook_events")
      .update({
        processing_status: "failed",
        error_message: err instanceof Error ? err.message : "Processing failed",
      })
      .eq("gateway", "razorpay")
      .eq("event_id", eventId);

    return NextResponse.json(
      {
        error: {
          code: "WEBHOOK_PROCESSING_FAILED",
          message: err instanceof Error ? err.message : "Failed to process webhook.",
        },
      },
      { status: 500 }
    );
  }
}
