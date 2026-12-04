import crypto from "node:crypto";

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

/**
 * Validates and returns server-only Razorpay credentials.
 * Never call from client components.
 */
export function getRazorpayConfig(): RazorpayConfig {
  if (typeof window !== "undefined") {
    throw new Error("Razorpay secrets cannot be accessed in browser context.");
  }

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!keyId) {
    throw new Error("Missing environment variable: RAZORPAY_KEY_ID");
  }
  if (!keySecret) {
    throw new Error("Missing environment variable: RAZORPAY_KEY_SECRET");
  }
  if (!webhookSecret) {
    throw new Error("Missing environment variable: RAZORPAY_WEBHOOK_SECRET");
  }

  return { keyId, keySecret, webhookSecret };
}

function constantTimeHexEquals(expectedHex: string, actualHex: string): boolean {
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const actualBuf = Buffer.from(actualHex, "utf8");
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Verifies Razorpay Checkout payment signature:
 * HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)
 */
export function verifyRazorpayCheckoutSignature({
  orderId,
  paymentId,
  signature,
  keySecret,
}: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret?: string;
}): boolean {
  if (!orderId || !paymentId || !signature) {
    return false;
  }
  const secret = keySecret ?? getRazorpayConfig().keySecret;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return constantTimeHexEquals(expected, signature.trim());
}

/**
 * Verifies Razorpay webhook X-Razorpay-Signature against the raw request body.
 */
export function verifyRazorpayWebhookSignature({
  rawBody,
  signature,
  webhookSecret,
}: {
  rawBody: string;
  signature: string;
  webhookSecret?: string;
}): boolean {
  if (!rawBody || !signature) {
    return false;
  }
  const secret = webhookSecret ?? getRazorpayConfig().webhookSecret;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return constantTimeHexEquals(expected, signature.trim());
}

export interface RazorpayOrderResponse {
  id: string;
  entity: "order";
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: "created" | "attempted" | "paid";
  created_at: number;
}

export interface RazorpayPaymentEntity {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  amount_refunded: number;
  error_description?: string | null;
}

function getBasicAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

/**
 * Creates a Razorpay Order server-side using authoritative server-computed amount in smallest currency unit (paise).
 */
export async function createRazorpayOrder({
  amountPaise,
  currency,
  receipt,
  notes,
}: {
  amountPaise: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  const { keyId, keySecret } = getRazorpayConfig();

  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: getBasicAuthHeader(keyId, keySecret),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency,
      receipt: receipt.slice(0, 40),
      notes,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Razorpay order creation failed (${res.status}): ${errText}`);
  }

  return (await res.json()) as RazorpayOrderResponse;
}

/**
 * Fetches payments associated with a Razorpay order for reconciliation.
 */
export async function fetchRazorpayOrderPayments(
  orderId: string
): Promise<{ items: RazorpayPaymentEntity[] }> {
  const { keyId, keySecret } = getRazorpayConfig();

  const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`, {
    method: "GET",
    headers: {
      Authorization: getBasicAuthHeader(keyId, keySecret),
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Razorpay fetch order payments failed (${res.status}): ${errText}`);
  }

  return (await res.json()) as { items: RazorpayPaymentEntity[] };
}

/**
 * Initiates a full or partial refund for a captured Razorpay payment.
 */
export async function createRazorpayRefund({
  paymentId,
  amountPaise,
  notes,
}: {
  paymentId: string;
  amountPaise?: number;
  notes?: Record<string, string>;
}): Promise<{ id: string; amount: number; status: string }> {
  const { keyId, keySecret } = getRazorpayConfig();

  const payload: Record<string, unknown> = {};
  if (amountPaise !== undefined) {
    payload.amount = amountPaise;
  }
  if (notes) {
    payload.notes = notes;
  }

  const res = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
    {
      method: "POST",
      headers: {
        Authorization: getBasicAuthHeader(keyId, keySecret),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Razorpay refund failed (${res.status}): ${errText}`);
  }

  return (await res.json()) as { id: string; amount: number; status: string };
}
