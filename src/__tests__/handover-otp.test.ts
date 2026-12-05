import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as availabilityGet } from "@/app/api/vehicles/[vehicleId]/availability/route";
import { ensureBookingHandoverOtp, generateHandoverOtpCode } from "@/lib/booking/handover-otp";
import {
  evaluateCustomerCancellation,
  resolveProviderTransition,
} from "@/lib/booking/state-machine";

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
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasLiveSupabase = Boolean(SUPABASE_URL && ANON_KEY && SERVICE_ROLE_KEY);

describe("Handover OTP & Out for Delivery State Machine", () => {
  it("generates 6-digit numeric OTP codes", () => {
    for (let i = 0; i < 20; i += 1) {
      const code = generateHandoverOtpCode();
      expect(code).toMatch(/^\d{6}$/);
    }
  });

  it("blocks direct 'start' transition without handover OTP verification", () => {
    const res = resolveProviderTransition("confirmed", "start");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toContain("Handover OTP verification is required");
    }
  });

  it("blocks customer self-cancellation once booking is out_for_delivery", () => {
    const futureStart = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const res = evaluateCustomerCancellation("out_for_delivery", futureStart);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toContain("out for delivery");
    }

    const confirmedRes = evaluateCustomerCancellation("confirmed", futureStart);
    expect(confirmedRes.ok).toBe(true);
  });
});

describe.skipIf(!hasLiveSupabase)("Handover OTP & Out for Delivery Live DB / RLS", () => {
  let adminClient: SupabaseClient;
  let customerClient: SupabaseClient;
  let otherCustomerClient: SupabaseClient;
  let providerClient: SupabaseClient;

  let customerUserId = "";
  let otherCustomerUserId = "";
  let providerUserId = "";
  let providerId = "";
  let shopId = "";
  let vehicleId = "";
  const createdBookingIds: string[] = [];

  const testSuffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const password = "TestPassword!234";

  beforeAll(async () => {
    adminClient = createClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const createTestUser = async (email: string, role: "customer" | "provider", name: string) => {
      const { data, error } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: name, role },
      });
      if (error || !data.user) {
        throw new Error(`Failed to create user ${email}: ${error?.message}`);
      }
      await adminClient.from("profiles").upsert({
        id: data.user.id,
        email,
        full_name: name,
        role,
      });
      return data.user.id;
    };

    customerUserId = await createTestUser(`otp-cust-${testSuffix}@example.com`, "customer", "OTP Customer");
    otherCustomerUserId = await createTestUser(
      `otp-other-${testSuffix}@example.com`,
      "customer",
      "Other Customer"
    );
    providerUserId = await createTestUser(`otp-prov-${testSuffix}@example.com`, "provider", "OTP Provider");

    customerClient = createClient(SUPABASE_URL!, ANON_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await customerClient.auth.signInWithPassword({
      email: `otp-cust-${testSuffix}@example.com`,
      password,
    });

    otherCustomerClient = createClient(SUPABASE_URL!, ANON_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await otherCustomerClient.auth.signInWithPassword({
      email: `otp-other-${testSuffix}@example.com`,
      password,
    });

    providerClient = createClient(SUPABASE_URL!, ANON_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await providerClient.auth.signInWithPassword({
      email: `otp-prov-${testSuffix}@example.com`,
      password,
    });

    const { data: provRow, error: provErr } = await adminClient
      .from("providers")
      .insert({
        user_id: providerUserId,
        business_name: `OTP Test Hub ${testSuffix}`,
        business_email: `otp-prov-${testSuffix}@example.com`,
        business_phone: "+91 9876500000",
        verification_status: "approved",
        is_suspended: false,
      })
      .select("id")
      .single();
    if (provErr || !provRow) throw new Error(`Provider insert failed: ${provErr?.message}`);
    providerId = provRow.id;

    const { data: shopRow, error: shopErr } = await adminClient
      .from("rental_shops")
      .insert({
        provider_id: providerId,
        name: `OTP Shop ${testSuffix}`,
        phone: "+91 9876500000",
        address_line: "100 Rajpur Road",
        city: "Dehradun",
        state: "Uttarakhand",
        postal_code: "248001",
        country: "India",
        timezone: "Asia/Kolkata",
        latitude: 30.3165,
        longitude: 78.0322,
        verification_status: "approved",
        is_active: true,
        delivery_enabled: true,
        delivery_radius_km: 15,
        delivery_fee: 150,
      })
      .select("id")
      .single();
    if (shopErr || !shopRow) throw new Error(`Shop insert failed: ${shopErr?.message}`);
    shopId = shopRow.id;

    const { data: vehRow, error: vehErr } = await adminClient
      .from("vehicles")
      .insert({
        shop_id: shopId,
        provider_id: providerId,
        title: "Honda Activa 6G Test",
        category: "scooter",
        make: "Honda",
        model: "Activa 6G",
        year: 2024,
        transmission: "automatic",
        fuel_type: "petrol",
        seating_capacity: 2,
        unit_identifier: `OTP-${testSuffix}`,
        daily_rate: 600,
        currency: "INR",
        is_active: true,
      })
      .select("id")
      .single();
    if (vehErr || !vehRow) throw new Error(`Vehicle insert failed: ${vehErr?.message}`);
    vehicleId = vehRow.id;
  }, 30_000);

  afterAll(async () => {
    if (!adminClient) return;
    for (const id of createdBookingIds) {
      await adminClient.from("booking_handover_otps").delete().eq("booking_id", id);
      await adminClient.from("booking_status_history").delete().eq("booking_id", id);
      await adminClient.from("payments").delete().eq("booking_id", id);
      await adminClient.from("bookings").delete().eq("id", id);
    }
    if (vehicleId) await adminClient.from("vehicles").delete().eq("id", vehicleId);
    if (shopId) await adminClient.from("rental_shops").delete().eq("id", shopId);
    if (providerId) await adminClient.from("providers").delete().eq("id", providerId);
    if (customerUserId) await adminClient.auth.admin.deleteUser(customerUserId);
    if (otherCustomerUserId) await adminClient.auth.admin.deleteUser(otherCustomerUserId);
    if (providerUserId) await adminClient.auth.admin.deleteUser(providerUserId);
  }, 30_000);

  it("enforces OTP RLS: customer sees OTP only when confirmed/out_for_delivery; provider and other customers see nothing", async () => {
    const startIso = new Date(Date.now() + 90 * 86400 * 1000).toISOString();
    const endIso = new Date(Date.now() + 91 * 86400 * 1000).toISOString();

    const { data: booking, error: createErr } = await customerClient.rpc("create_booking_atomic", {
      p_customer_id: customerUserId,
      p_vehicle_id: vehicleId,
      p_start_time: startIso,
      p_end_time: endIso,
      p_fulfillment_type: "delivery",
      p_delivery_address: "Near Clock Tower, Dehradun",
      p_delivery_lat: 30.324,
      p_delivery_lng: 78.041,
      p_payment_method: "pay_at_pickup",
    });

    expect(createErr).toBeNull();
    expect(booking.status).toBe("pending");
    createdBookingIds.push(booking.id);

    // Pending booking should have NO OTP row
    const { data: pendingOtp } = await adminClient
      .from("booking_handover_otps")
      .select("otp_code")
      .eq("booking_id", booking.id)
      .maybeSingle();
    expect(pendingOtp).toBeNull();

    // Confirm booking and generate OTP idempotently
    await adminClient
      .from("bookings")
      .update({ status: "confirmed", confirmed_at: new Date().toISOString() })
      .eq("id", booking.id);

    const gen1 = await ensureBookingHandoverOtp(adminClient, booking.id);
    expect(gen1.ok).toBe(true);

    const { data: otpAfterGen1 } = await adminClient
      .from("booking_handover_otps")
      .select("otp_code")
      .eq("booking_id", booking.id)
      .single();
    expect(otpAfterGen1?.otp_code).toMatch(/^\d{6}$/);

    // Idempotency check
    const gen2 = await ensureBookingHandoverOtp(adminClient, booking.id);
    expect(gen2.ok).toBe(true);
    const { data: otpAfterGen2 } = await adminClient
      .from("booking_handover_otps")
      .select("otp_code")
      .eq("booking_id", booking.id)
      .single();
    expect(otpAfterGen2?.otp_code).toBe(otpAfterGen1?.otp_code);

    // Owning customer CAN read OTP when confirmed
    const { data: custOtp } = await customerClient
      .from("booking_handover_otps")
      .select("otp_code")
      .eq("booking_id", booking.id)
      .maybeSingle();
    expect(custOtp?.otp_code).toBe(otpAfterGen1?.otp_code);

    // Other customer CANNOT read OTP
    const { data: otherOtp } = await otherCustomerClient
      .from("booking_handover_otps")
      .select("otp_code")
      .eq("booking_id", booking.id)
      .maybeSingle();
    expect(otherOtp).toBeNull();

    // Provider CANNOT read OTP via RLS
    const { data: provOtp } = await providerClient
      .from("booking_handover_otps")
      .select("otp_code")
      .eq("booking_id", booking.id)
      .maybeSingle();
    expect(provOtp).toBeNull();

    // Move to out_for_delivery -> customer still sees OTP, and slot blocks overlapping bookings!
    const { error: ofdErr } = await adminClient
      .from("bookings")
      .update({
        status: "out_for_delivery",
        out_for_delivery_at: new Date().toISOString(),
        delivery_partner_name: "Rohan",
      })
      .eq("id", booking.id);
    expect(ofdErr).toBeNull();

    const { data: custOtpOfd } = await customerClient
      .from("booking_handover_otps")
      .select("otp_code")
      .eq("booking_id", booking.id)
      .maybeSingle();
    expect(custOtpOfd?.otp_code).toBe(otpAfterGen1?.otp_code);

    // Overlapping availability check must show unavailable while out_for_delivery
    const availReq = new Request(
      `http://localhost/api/vehicles/${vehicleId}/availability?start_time=${encodeURIComponent(
        startIso
      )}&end_time=${encodeURIComponent(endIso)}`
    );
    const availRes = await availabilityGet(availReq, {
      params: Promise.resolve({ vehicleId }),
    });
    const availData = await availRes.json();
    expect(availRes.status).toBe(200);
    expect(availData.available).toBe(false);

    // Overlapping create_booking_atomic must fail while out_for_delivery
    const { error: overlapErr } = await otherCustomerClient.rpc("create_booking_atomic", {
      p_customer_id: otherCustomerUserId,
      p_vehicle_id: vehicleId,
      p_start_time: startIso,
      p_end_time: endIso,
      p_fulfillment_type: "pickup",
      p_payment_method: "pay_at_pickup",
    });
    expect(overlapErr).not.toBeNull();
  }, 30_000);
});
