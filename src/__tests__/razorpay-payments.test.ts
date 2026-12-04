import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as razorpayWebhookPost } from "@/app/api/webhooks/razorpay/route";
import {
  canTransitionPaymentStatus,
  releaseExpiredBookingHolds,
} from "@/lib/payments/payment-service";
import {
  createRazorpayOrder,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from "@/lib/payments/razorpay";
import type { BookingRow, PaymentRow } from "@/types/database";

function loadEnvLocal(): Record<string, string> {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(envPath, "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const idx = line.indexOf("=");
        return [
          line.slice(0, idx).trim(),
          line.slice(idx + 1).trim().replace(/^"|"$/g, ""),
        ];
      })
  );
}

const localEnv = loadEnvLocal();
for (const [k, v] of Object.entries(localEnv)) {
  if (!process.env[k] && v) {
    process.env[k] = v;
  }
}

// Use test-only fallback credentials when .env.local Razorpay keys are blank
if (!process.env.RAZORPAY_KEY_ID) process.env.RAZORPAY_KEY_ID = "rzp_test_vitest_placeholder";
if (!process.env.RAZORPAY_KEY_SECRET) process.env.RAZORPAY_KEY_SECRET = "rzp_secret_vitest_placeholder";
if (!process.env.RAZORPAY_WEBHOOK_SECRET) process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_vitest_placeholder";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET;

const hasLiveSupabase = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY);
const hasRealRazorpayTestCreds = Boolean(
  localEnv.RAZORPAY_KEY_ID?.startsWith("rzp_test_") && localEnv.RAZORPAY_KEY_SECRET
);

function signWebhookBody(rawBody: string): string {
  return crypto
    .createHmac("sha256", RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");
}

function makeWebhookRequest(
  payload: Record<string, unknown>,
  eventId: string,
  signatureOverride?: string
): Request {
  const rawBody = JSON.stringify(payload);
  const signature = signatureOverride ?? signWebhookBody(rawBody);
  return new Request("http://localhost/api/webhooks/razorpay", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-razorpay-signature": signature,
      "x-razorpay-event-id": eventId,
    },
    body: rawBody,
  });
}

describe("Phase 8: Razorpay Payment Integration (Unit & Live Test Mode)", () => {
  it("verifies valid checkout signatures and rejects invalid or tampered signatures", () => {
    const secret = "test_secret_123";
    const orderId = "order_test_001";
    const paymentId = "pay_test_001";
    const validSig = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(
      verifyRazorpayCheckoutSignature({
        orderId,
        paymentId,
        signature: validSig,
        keySecret: secret,
      })
    ).toBe(true);

    expect(
      verifyRazorpayCheckoutSignature({
        orderId,
        paymentId,
        signature: "0".repeat(validSig.length),
        keySecret: secret,
      })
    ).toBe(false);

    expect(
      verifyRazorpayCheckoutSignature({
        orderId,
        paymentId: "pay_tampered",
        signature: validSig,
        keySecret: secret,
      })
    ).toBe(false);
  });

  it("verifies valid webhook signatures and rejects tampered raw bodies", () => {
    const secret = "whsec_test_123";
    const rawBody = JSON.stringify({ event: "payment.captured" });
    const sig = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

    expect(
      verifyRazorpayWebhookSignature({ rawBody, signature: sig, webhookSecret: secret })
    ).toBe(true);
    expect(
      verifyRazorpayWebhookSignature({
        rawBody: rawBody + " ",
        signature: sig,
        webhookSecret: secret,
      })
    ).toBe(false);
  });

  it("enforces monotonic payment state transitions (never regresses paid/refunded)", () => {
    expect(canTransitionPaymentStatus("unpaid", "initiated")).toBe(true);
    expect(canTransitionPaymentStatus("initiated", "paid")).toBe(true);
    expect(canTransitionPaymentStatus("initiated", "failed")).toBe(true);
    expect(canTransitionPaymentStatus("paid", "partially_refunded")).toBe(true);
    expect(canTransitionPaymentStatus("paid", "refunded")).toBe(true);

    // Out-of-order / regression blocks
    expect(canTransitionPaymentStatus("paid", "authorized")).toBe(false);
    expect(canTransitionPaymentStatus("paid", "failed")).toBe(false);
    expect(canTransitionPaymentStatus("paid", "initiated")).toBe(false);
    expect(canTransitionPaymentStatus("refunded", "paid")).toBe(false);
    expect(canTransitionPaymentStatus("refunded", "failed")).toBe(false);
  });

  it("creates a Razorpay Test Mode order via server-side API (live if rzp_test_ configured, else mocked transport)", async () => {
    if (hasRealRazorpayTestCreds) {
      const order = await createRazorpayOrder({
        amountPaise: 150000,
        currency: "INR",
        receipt: `TEST-${Date.now()}`,
        notes: { env: "vitest_test_mode" },
      });

      expect(order.id).toMatch(/^order_/);
      expect(order.amount).toBe(150000);
      expect(order.currency).toBe("INR");
      expect(order.status).toBe("created");
      return;
    }

    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "order_test_mock_123",
          entity: "order",
          amount: 150000,
          amount_paid: 0,
          amount_due: 150000,
          currency: "INR",
          receipt: "TEST-RECEIPT",
          status: "created",
          created_at: 1796330000,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchSpy);
    try {
      const order = await createRazorpayOrder({
        amountPaise: 150000,
        currency: "INR",
        receipt: "TEST-RECEIPT",
      });
      expect(order.id).toBe("order_test_mock_123");
      expect(order.amount).toBe(150000);
      expect(fetchSpy).toHaveBeenCalledWith(
        "https://api.razorpay.com/v1/orders",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: expect.stringMatching(/^Basic /),
          }),
        })
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe.skipIf(!hasLiveSupabase)(
  "Phase 8: Webhook Idempotency, Refunds, Hold Expiration & Late Payment Reconciliation",
  () => {
    let adminClient: SupabaseClient;
    let customerId: string;
    let secondCustomerId: string;
    let vehicleId: string;
    let shopId: string;
    let providerId: string;
    const createdBookingIds: string[] = [];
    const createdEventIds: string[] = [];

    beforeAll(async () => {
      adminClient = createClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const ts = Date.now();
      const { data: u1 } = await adminClient.auth.admin.createUser({
        email: `rzp.cust1.${ts}@strada.local`,
        password: "VerifyPass123!",
        email_confirm: true,
      });
      const { data: u2 } = await adminClient.auth.admin.createUser({
        email: `rzp.cust2.${ts}@strada.local`,
        password: "VerifyPass123!",
        email_confirm: true,
      });
      customerId = u1.user!.id;
      secondCustomerId = u2.user!.id;

      await adminClient.from("profiles").upsert([
        {
          id: customerId,
          email: `rzp.cust1.${ts}@strada.local`,
          full_name: "Razorpay Test Customer 1",
          role: "customer",
        },
        {
          id: secondCustomerId,
          email: `rzp.cust2.${ts}@strada.local`,
          full_name: "Razorpay Test Customer 2",
          role: "customer",
        },
      ]);

      const { data: vehicle } = await adminClient
        .from("vehicles")
        .select("id, shop_id, provider_id")
        .eq("is_active", true)
        .limit(1)
        .single<{ id: string; shop_id: string; provider_id: string }>();

      vehicleId = vehicle!.id;
      shopId = vehicle!.shop_id;
      providerId = vehicle!.provider_id;
    });

    afterAll(async () => {
      if (createdBookingIds.length > 0) {
        await adminClient.from("payments").delete().in("booking_id", createdBookingIds);
        await adminClient
          .from("booking_status_history")
          .delete()
          .in("booking_id", createdBookingIds);
        await adminClient.from("bookings").delete().in("id", createdBookingIds);
      }
      if (createdEventIds.length > 0) {
        await adminClient
          .from("payment_webhook_events")
          .delete()
          .in("event_id", createdEventIds);
      }
      if (customerId) {
        await adminClient.from("profiles").delete().eq("id", customerId);
        await adminClient.auth.admin.deleteUser(customerId);
      }
      if (secondCustomerId) {
        await adminClient.from("profiles").delete().eq("id", secondCustomerId);
        await adminClient.auth.admin.deleteUser(secondCustomerId);
      }
    });

    async function createBookingAndPayment({
      custId,
      offsetDays,
      expiresInMinutes,
      orderId,
    }: {
      custId: string;
      offsetDays: number;
      expiresInMinutes: number;
      orderId: string;
    }): Promise<{ booking: BookingRow; payment: PaymentRow }> {
      const start = new Date(Date.now() + offsetDays * 86400 * 1000).toISOString();
      const end = new Date(Date.now() + (offsetDays + 1) * 86400 * 1000).toISOString();
      const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000).toISOString();
      const ref = `RZP-TEST-${Math.floor(100000 + Math.random() * 900000)}`;

      const { data: booking, error: bErr } = await adminClient
        .from("bookings")
        .insert({
          booking_reference: ref,
          customer_id: custId,
          vehicle_id: vehicleId,
          shop_id: shopId,
          provider_id: providerId,
          start_time: start,
          end_time: end,
          fulfillment_type: "pickup",
          base_amount: 1000,
          delivery_fee: 0,
          total_amount: 1000,
          currency: "INR",
          status: "pending",
          expires_at: expiresAt,
        })
        .select("*")
        .single<BookingRow>();

      if (bErr || !booking) throw new Error(`Booking insert failed: ${bErr?.message}`);
      createdBookingIds.push(booking.id);

      const { data: payment, error: pErr } = await adminClient
        .from("payments")
        .insert({
          booking_id: booking.id,
          customer_id: custId,
          provider_id: providerId,
          amount: 1000,
          currency: "INR",
          payment_method: "online",
          status: "initiated",
          gateway: "razorpay",
          gateway_order_id: orderId,
        })
        .select("*")
        .single<PaymentRow>();

      if (pErr || !payment) throw new Error(`Payment insert failed: ${pErr?.message}`);
      return { booking, payment };
    }

    it("rejects invalid webhook signature with 401", async () => {
      const req = makeWebhookRequest(
        { event: "payment.captured" },
        `evt_invalid_${Date.now()}`,
        "invalid_signature_hex"
      );
      const res = await razorpayWebhookPost(req);
      expect(res.status).toBe(401);
    });

    it(
      "processes payment.captured, deduplicates duplicate webhooks, ignores out-of-order payment.failed, and updates refunds",
      async () => {
      const ts = Date.now();
      const orderId = `order_test_${ts}_1`;
      const paymentId = `pay_test_${ts}_1`;
      const { booking } = await createBookingAndPayment({
        custId: customerId,
        offsetDays: 45,
        expiresInMinutes: 30,
        orderId,
      });

      const captureEventId = `evt_cap_${ts}`;
      createdEventIds.push(captureEventId);
      const capturePayload = {
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: paymentId,
              order_id: orderId,
              amount: 100000,
              status: "captured",
            },
          },
        },
      };

      // 1. First webhook processes payment.captured
      const res1 = await razorpayWebhookPost(makeWebhookRequest(capturePayload, captureEventId));
      expect(res1.status).toBe(200);
      const body1 = await res1.json();
      expect(body1.ok).toBe(true);
      expect(body1.duplicate).toBeUndefined();

      // 2. Duplicate webhook with same event_id returns 200 { duplicate: true }
      const resDup = await razorpayWebhookPost(makeWebhookRequest(capturePayload, captureEventId));
      expect(resDup.status).toBe(200);
      const bodyDup = await resDup.json();
      expect(bodyDup.duplicate).toBe(true);

      // Verify booking confirmed and payment paid
      const { data: paidRow } = await adminClient
        .from("payments")
        .select("*")
        .eq("booking_id", booking.id)
        .single<PaymentRow>();
      expect(paidRow?.status).toBe("paid");
      expect(paidRow?.gateway_payment_id).toBe(paymentId);

      const { data: confirmedBooking } = await adminClient
        .from("bookings")
        .select("status")
        .eq("id", booking.id)
        .single<{ status: string }>();
      expect(confirmedBooking?.status).toBe("confirmed");

      // 3. Out-of-order payment.failed must NOT overwrite 'paid'
      const failEventId = `evt_fail_late_${ts}`;
      createdEventIds.push(failEventId);
      const resFail = await razorpayWebhookPost(
        makeWebhookRequest(
          {
            event: "payment.failed",
            payload: {
              payment: {
                entity: { id: paymentId, order_id: orderId, status: "failed" },
              },
            },
          },
          failEventId
        )
      );
      expect(resFail.status).toBe(200);

      const { data: stillPaid } = await adminClient
        .from("payments")
        .select("status")
        .eq("booking_id", booking.id)
        .single<{ status: string }>();
      expect(stillPaid?.status).toBe("paid");

      // 4. Partial refund -> partially_refunded; Full remaining refund -> refunded
      const refund1Id = `evt_ref1_${ts}`;
      const refund2Id = `evt_ref2_${ts}`;
      createdEventIds.push(refund1Id, refund2Id);

      await razorpayWebhookPost(
        makeWebhookRequest(
          {
            event: "refund.processed",
            payload: {
              refund: {
                entity: { id: `rfnd_1_${ts}`, payment_id: paymentId, amount: 40000 },
              },
            },
          },
          refund1Id
        )
      );

      const { data: partialRow } = await adminClient
        .from("payments")
        .select("status, refunded_amount")
        .eq("booking_id", booking.id)
        .single<{ status: string; refunded_amount: number }>();
      expect(partialRow?.status).toBe("partially_refunded");
      expect(Number(partialRow?.refunded_amount)).toBe(400);

      await razorpayWebhookPost(
        makeWebhookRequest(
          {
            event: "refund.processed",
            payload: {
              refund: {
                entity: { id: `rfnd_2_${ts}`, payment_id: paymentId, amount: 60000 },
              },
            },
          },
          refund2Id
        )
      );

      const { data: fullRefundRow } = await adminClient
        .from("payments")
        .select("status, refunded_amount")
        .eq("booking_id", booking.id)
        .single<{ status: string; refunded_amount: number }>();
      expect(fullRefundRow?.status).toBe("refunded");
      expect(Number(fullRefundRow?.refunded_amount)).toBe(1000);
    },
    20_000
    );

    it("handles payment.failed on an initiated booking without closing the booking prematurely", async () => {
      const ts = Date.now();
      const orderId = `order_fail_${ts}`;
      const paymentId = `pay_fail_${ts}`;
      const { booking } = await createBookingAndPayment({
        custId: customerId,
        offsetDays: 50,
        expiresInMinutes: 30,
        orderId,
      });

      const failEventId = `evt_fail_${ts}`;
      createdEventIds.push(failEventId);
      const res = await razorpayWebhookPost(
        makeWebhookRequest(
          {
            event: "payment.failed",
            payload: {
              payment: {
                entity: { id: paymentId, order_id: orderId, status: "failed" },
              },
            },
          },
          failEventId
        )
      );
      expect(res.status).toBe(200);

      const { data: failedPayment } = await adminClient
        .from("payments")
        .select("status")
        .eq("booking_id", booking.id)
        .single<{ status: string }>();
      expect(failedPayment?.status).toBe("failed");

      const { data: pendingBooking } = await adminClient
        .from("bookings")
        .select("status")
        .eq("id", booking.id)
        .single<{ status: string }>();
      expect(pendingBooking?.status).toBe("pending");
    });

    it("releases expired reservation holds and prevents double-booking on delayed successful payment", async () => {
      const ts = Date.now();
      const orderId1 = `order_exp_${ts}`;
      const paymentId1 = `pay_exp_${ts}`;

      // 1. Create booking #1 with expired hold (-10 minutes)
      const { booking: expiredBooking } = await createBookingAndPayment({
        custId: customerId,
        offsetDays: 60,
        expiresInMinutes: -10,
        orderId: orderId1,
      });

      const released = await releaseExpiredBookingHolds(adminClient, vehicleId);
      expect(released).toBeGreaterThanOrEqual(1);

      const { data: afterExpire } = await adminClient
        .from("bookings")
        .select("status")
        .eq("id", expiredBooking.id)
        .single<{ status: string }>();
      expect(afterExpire?.status).toBe("expired");

      // 2. Customer #2 reserves the now-freed slot for the exact same window
      const { data: competingBooking, error: compErr } = await adminClient
        .from("bookings")
        .insert({
          booking_reference: `RZP-COMP-${Math.floor(100000 + Math.random() * 900000)}`,
          customer_id: secondCustomerId,
          vehicle_id: vehicleId,
          shop_id: shopId,
          provider_id: providerId,
          start_time: expiredBooking.start_time,
          end_time: expiredBooking.end_time,
          fulfillment_type: "pickup",
          base_amount: 1000,
          delivery_fee: 0,
          total_amount: 1000,
          currency: "INR",
          status: "confirmed",
        })
        .select("*")
        .single<BookingRow>();

      expect(compErr).toBeNull();
      createdBookingIds.push(competingBooking!.id);

      // 3. Delayed payment.captured webhook arrives for expiredBooking -> MUST NOT double-book!
      const lateEventId = `evt_late_cap_${ts}`;
      createdEventIds.push(lateEventId);
      const res = await razorpayWebhookPost(
        makeWebhookRequest(
          {
            event: "payment.captured",
            payload: {
              payment: {
                entity: { id: paymentId1, order_id: orderId1, amount: 100000, status: "captured" },
              },
            },
          },
          lateEventId
        )
      );
      expect(res.status).toBe(200);

      // Expired booking remains expired (no double booking), while payment is recorded paid
      const { data: stillExpired } = await adminClient
        .from("bookings")
        .select("status")
        .eq("id", expiredBooking.id)
        .single<{ status: string }>();
      expect(stillExpired?.status).toBe("expired");

      const { data: latePaid } = await adminClient
        .from("payments")
        .select("status")
        .eq("booking_id", expiredBooking.id)
        .single<{ status: string }>();
      expect(latePaid?.status).toBe("paid");

      const { data: history } = await adminClient
        .from("booking_status_history")
        .select("note")
        .eq("booking_id", expiredBooking.id)
        .order("created_at", { ascending: false })
        .limit(1);
      expect(history?.[0]?.note).toContain("slot unavailable");
    },
    20_000
    );
  }
);
