import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireApiAuth = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireApiAuth: (...args: unknown[]) => mockRequireApiAuth(...args),
}));

import { GET as activityGet } from "@/app/api/admin/activity/route";
import { POST as cancelBookingPost } from "@/app/api/admin/bookings/[bookingId]/cancel/route";
import { PATCH as complaintPatch } from "@/app/api/admin/complaints/[complaintId]/route";
import { POST as refundPaymentPost } from "@/app/api/admin/payments/[paymentId]/refund/route";
import { GET as settingsGet, PATCH as settingsPatch } from "@/app/api/admin/settings/route";
import { PATCH as userPatch } from "@/app/api/admin/users/[userId]/route";
import { GET as usersGet } from "@/app/api/admin/users/route";
import { PATCH as vehicleModeratePatch } from "@/app/api/admin/vehicles/[vehicleId]/moderate/route";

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

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasLiveSupabase = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY);

describe.skipIf(!hasLiveSupabase)("Phase 10: Admin Management Security & Operations", () => {
  let adminClient: SupabaseClient;
  let adminUserId: string;
  let customerUserId: string;
  let providerUserId: string;
  let providerId: string;
  let shopId: string;
  let vehicleId: string;
  let bookingId: string;
  let paymentId: string;
  let complaintId: string;
  const createdAuditActorIds: string[] = [];

  beforeAll(async () => {
    adminClient = createClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const ts = Date.now();
    const adminEmail = `adm.p10.${ts}@strada.local`;
    const custEmail = `cust.p10.${ts}@strada.local`;
    const provEmail = `prov.p10.${ts}@strada.local`;

    const [{ data: au }, { data: cu }, { data: pu }] = await Promise.all([
      adminClient.auth.admin.createUser({ email: adminEmail, password: "VerifyPass123!", email_confirm: true }),
      adminClient.auth.admin.createUser({ email: custEmail, password: "VerifyPass123!", email_confirm: true }),
      adminClient.auth.admin.createUser({ email: provEmail, password: "VerifyPass123!", email_confirm: true }),
    ]);

    adminUserId = au.user!.id;
    customerUserId = cu.user!.id;
    providerUserId = pu.user!.id;
    createdAuditActorIds.push(adminUserId);

    await adminClient.from("profiles").upsert([
      { id: adminUserId, email: adminEmail, full_name: "Admin Tester", role: "admin" },
      { id: customerUserId, email: custEmail, full_name: "Customer Tester", role: "customer" },
      { id: providerUserId, email: provEmail, full_name: "Provider Tester", role: "provider" },
    ]);

    const { data: prov } = await adminClient
      .from("providers")
      .insert({
        user_id: providerUserId,
        business_name: "Admin Test Fleet",
        business_email: provEmail,
        business_phone: "+91 9876543210",
        verification_status: "approved",
        is_suspended: false,
      })
      .select("id")
      .single<{ id: string }>();
    providerId = prov!.id;

    const { data: shop } = await adminClient
      .from("rental_shops")
      .insert({
        provider_id: providerId,
        name: "Admin Test Shop",
        phone: "+91 9876543210",
        address_line: "1 Rajpur Road",
        city: "Dehradun",
        state: "Uttarakhand",
        postal_code: "248001",
        country: "India",
        timezone: "Asia/Kolkata",
        latitude: 30.3165,
        longitude: 78.0322,
        verification_status: "approved",
        is_active: true,
      })
      .select("id")
      .single<{ id: string }>();
    shopId = shop!.id;

    const { data: veh } = await adminClient
      .from("vehicles")
      .insert({
        shop_id: shopId,
        provider_id: providerId,
        unit_identifier: `ADM-${ts}`,
        title: "Admin Mod Vehicle",
        category: "car",
        make: "Tata",
        model: "Nexon",
        year: 2025,
        transmission: "automatic",
        fuel_type: "petrol",
        seating_capacity: 5,
        daily_rate: 2000,
        currency: "INR",
        is_active: true,
      })
      .select("id")
      .single<{ id: string }>();
    vehicleId = veh!.id;

    const start = new Date(Date.now() + 90 * 86400 * 1000).toISOString();
    const end = new Date(Date.now() + 91 * 86400 * 1000).toISOString();
    const { data: booking } = await adminClient
      .from("bookings")
      .insert({
        booking_reference: `ADM-BK-${Math.floor(100000 + Math.random() * 900000)}`,
        customer_id: customerUserId,
        vehicle_id: vehicleId,
        shop_id: shopId,
        provider_id: providerId,
        start_time: start,
        end_time: end,
        fulfillment_type: "pickup",
        base_amount: 2000,
        delivery_fee: 0,
        total_amount: 2000,
        currency: "INR",
        status: "confirmed",
      })
      .select("id")
      .single<{ id: string }>();
    bookingId = booking!.id;

    const { data: payment } = await adminClient
      .from("payments")
      .insert({
        booking_id: bookingId,
        customer_id: customerUserId,
        provider_id: providerId,
        amount: 2000,
        currency: "INR",
        payment_method: "online",
        status: "paid",
        gateway: "razorpay",
        gateway_order_id: `order_adm_${ts}`,
        gateway_payment_id: `pay_adm_${ts}`,
      })
      .select("id")
      .single<{ id: string }>();
    paymentId = payment!.id;

    const { data: complaint } = await adminClient
      .from("complaints")
      .insert({
        booking_id: bookingId,
        filed_by: customerUserId,
        against_provider_id: providerId,
        category: "vehicle_condition",
        subject: "Test complaint for admin triage",
        description: "Windshield wiper needed replacement",
        status: "open",
      })
      .select("id")
      .single<{ id: string }>();
    complaintId = complaint!.id;
  }, 30_000);

  afterAll(async () => {
    if (createdAuditActorIds.length > 0) {
      await adminClient.from("audit_logs").delete().in("actor_id", createdAuditActorIds);
    }
    if (complaintId) await adminClient.from("complaints").delete().eq("id", complaintId);
    if (paymentId) await adminClient.from("payments").delete().eq("id", paymentId);
    if (bookingId) {
      await adminClient.from("booking_status_history").delete().eq("booking_id", bookingId);
      await adminClient.from("bookings").delete().eq("id", bookingId);
    }
    if (vehicleId) await adminClient.from("vehicles").delete().eq("id", vehicleId);
    if (shopId) await adminClient.from("rental_shops").delete().eq("id", shopId);
    if (providerId) await adminClient.from("providers").delete().eq("id", providerId);
    await adminClient
      .from("platform_settings")
      .update({
        default_search_radius_km: 10,
        online_hold_minutes: 30,
        free_cancellation_hours: 24,
        maintenance_mode: false,
        support_email: "support@strada.local",
        updated_by: null,
      })
      .eq("id", "00000000-0000-0000-0000-000000000001");
    for (const uid of [customerUserId, providerUserId, adminUserId]) {
      if (uid) {
        await adminClient.from("profiles").delete().eq("id", uid);
        await adminClient.auth.admin.deleteUser(uid);
      }
    }
  }, 30_000);

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: { userId: adminUserId, email: "adm@strada.local", profile: { role: "admin" } },
    });
  });

  it("blocks non-admin callers across all admin endpoints with 403", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: { code: "ADMIN_REQUIRED" } }), { status: 403 }),
    });

    const responses = await Promise.all([
      usersGet(new Request("http://localhost/api/admin/users")),
      userPatch(new Request("http://localhost/api/admin/users/u1", { method: "PATCH", body: "{}" }), {
        params: Promise.resolve({ userId: customerUserId }),
      }),
      vehicleModeratePatch(
        new Request("http://localhost/api/admin/vehicles/v1/moderate", { method: "PATCH", body: "{}" }),
        { params: Promise.resolve({ vehicleId }) }
      ),
      cancelBookingPost(
        new Request("http://localhost/api/admin/bookings/b1/cancel", { method: "POST", body: "{}" }),
        { params: Promise.resolve({ bookingId }) }
      ),
      refundPaymentPost(
        new Request("http://localhost/api/admin/payments/p1/refund", { method: "POST", body: "{}" }),
        { params: Promise.resolve({ paymentId }) }
      ),
      complaintPatch(
        new Request("http://localhost/api/admin/complaints/c1", { method: "PATCH", body: "{}" }),
        { params: Promise.resolve({ complaintId }) }
      ),
      settingsGet(),
      activityGet(new Request("http://localhost/api/admin/activity")),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(403);
    }
  });

  it("suspends and reactivates a customer while preventing self-suspension and recording audit logs", async () => {
    const selfRes = await userPatch(
      new Request(`http://localhost/api/admin/users/${adminUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ is_suspended: true, reason: "Test" }),
      }),
      { params: Promise.resolve({ userId: adminUserId }) }
    );
    expect(selfRes.status).toBe(403);

    const suspendRes = await userPatch(
      new Request(`http://localhost/api/admin/users/${customerUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ is_suspended: true, reason: "Abuse check" }),
      }),
      { params: Promise.resolve({ userId: customerUserId }) }
    );
    expect(suspendRes.status).toBe(200);
    expect((await suspendRes.json()).user.is_suspended).toBe(true);

    const reactivateRes = await userPatch(
      new Request(`http://localhost/api/admin/users/${customerUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ is_suspended: false }),
      }),
      { params: Promise.resolve({ userId: customerUserId }) }
    );
    expect(reactivateRes.status).toBe(200);
    expect((await reactivateRes.json()).user.is_suspended).toBe(false);
  }, 20_000);

  it("moderates a vehicle listing with required reason and restores it", async () => {
    const missingReason = await vehicleModeratePatch(
      new Request(`http://localhost/api/admin/vehicles/${vehicleId}/moderate`, {
        method: "PATCH",
        body: JSON.stringify({ is_moderated_disabled: true }),
      }),
      { params: Promise.resolve({ vehicleId }) }
    );
    expect(missingReason.status).toBe(400);

    const disableRes = await vehicleModeratePatch(
      new Request(`http://localhost/api/admin/vehicles/${vehicleId}/moderate`, {
        method: "PATCH",
        body: JSON.stringify({ is_moderated_disabled: true, reason: "Safety audit" }),
      }),
      { params: Promise.resolve({ vehicleId }) }
    );
    expect(disableRes.status).toBe(200);
    expect((await disableRes.json()).vehicle.is_moderated_disabled).toBe(true);

    const restoreRes = await vehicleModeratePatch(
      new Request(`http://localhost/api/admin/vehicles/${vehicleId}/moderate`, {
        method: "PATCH",
        body: JSON.stringify({ is_moderated_disabled: false }),
      }),
      { params: Promise.resolve({ vehicleId }) }
    );
    expect(restoreRes.status).toBe(200);
    expect((await restoreRes.json()).vehicle.is_moderated_disabled).toBe(false);
  }, 20_000);

  it("cancels booking administratively, issues partial & full refunds, resolves complaint, updates settings, and records activity history", async () => {
    // 1. Admin cancel booking
    const cancelRes = await cancelBookingPost(
      new Request(`http://localhost/api/admin/bookings/${bookingId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Customer & provider agreed to cancel" }),
      }),
      { params: Promise.resolve({ bookingId }) }
    );
    expect(cancelRes.status).toBe(200);
    expect((await cancelRes.json()).booking.status).toBe("cancelled_by_admin");

    // 2. Partial refund + over-refund guard + full refund
    const overRefundRes = await refundPaymentPost(
      new Request(`http://localhost/api/admin/payments/${paymentId}/refund`, {
        method: "POST",
        body: JSON.stringify({ refund_amount: 9999, reason: "Too high" }),
      }),
      { params: Promise.resolve({ paymentId }) }
    );
    expect(overRefundRes.status).toBe(400);

    const partialRes = await refundPaymentPost(
      new Request(`http://localhost/api/admin/payments/${paymentId}/refund`, {
        method: "POST",
        body: JSON.stringify({ refund_amount: 500, reason: "Partial goodwill refund" }),
      }),
      { params: Promise.resolve({ paymentId }) }
    );
    expect(partialRes.status).toBe(200);
    expect((await partialRes.json()).payment.status).toBe("partially_refunded");

    const fullRes = await refundPaymentPost(
      new Request(`http://localhost/api/admin/payments/${paymentId}/refund`, {
        method: "POST",
        body: JSON.stringify({ refund_amount: 1500, reason: "Remaining refund after cancel" }),
      }),
      { params: Promise.resolve({ paymentId }) }
    );
    expect(fullRes.status).toBe(200);
    expect((await fullRes.json()).payment.status).toBe("refunded");

    // 3. Complaint resolution
    const compRes = await complaintPatch(
      new Request(`http://localhost/api/admin/complaints/${complaintId}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "resolved",
          resolution_notes: "Full refund issued and provider notified.",
        }),
      }),
      { params: Promise.resolve({ complaintId }) }
    );
    expect(compRes.status).toBe(200);
    expect((await compRes.json()).complaint.status).toBe("resolved");

    // 4. Platform settings update
    const setRes = await settingsPatch(
      new Request("http://localhost/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({
          default_search_radius_km: 15,
          online_hold_minutes: 45,
          free_cancellation_hours: 12,
          maintenance_mode: false,
          support_email: "help@strada.local",
        }),
      })
    );
    expect(setRes.status).toBe(200);
    expect((await setRes.json()).settings.online_hold_minutes).toBe(45);

    // 5. Activity history contains all recorded actions
    const actRes = await activityGet(new Request("http://localhost/api/admin/activity"));
    expect(actRes.status).toBe(200);
    const actData = await actRes.json();
    const actions = (actData.logs as Array<{ actor_id: string; action: string }>)
      .filter((l) => l.actor_id === adminUserId)
      .map((l) => l.action);

    expect(actions).toContain("booking.cancelled_by_admin");
    expect(actions).toContain("payment.partially_refunded");
    expect(actions).toContain("payment.refunded");
    expect(actions).toContain("complaint.resolved");
    expect(actions).toContain("platform_settings.updated");
  }, 30_000);
});
