import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as availabilityGet } from "@/app/api/vehicles/[vehicleId]/availability/route";
import { validateShopPayload } from "@/lib/validation/shop";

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

describe("Phase 9: Provider Delivery Configuration Validation", () => {
  const baseShop = {
    name: "Strada Delivery Hub",
    phone: "+91 9876543210",
    address_line: "12 MG Road",
    city: "Dehradun",
    state: "Uttarakhand",
    postal_code: "248001",
    country: "India",
    timezone: "Asia/Kolkata",
    latitude: 30.3165,
    longitude: 78.0322,
  };

  it("allows enabling delivery with valid radius and fee, and disabling delivery independently", () => {
    const enabled = validateShopPayload({
      ...baseShop,
      delivery_enabled: true,
      delivery_radius_km: 10,
      delivery_fee: 250,
    });
    expect(enabled.ok).toBe(true);
    if (enabled.ok) {
      expect(enabled.data.delivery_enabled).toBe(true);
      expect(enabled.data.delivery_radius_km).toBe(10);
      expect(enabled.data.delivery_fee).toBe(250);
    }

    const disabled = validateShopPayload({
      ...baseShop,
      delivery_enabled: false,
      delivery_radius_km: 10,
      delivery_fee: 250,
    });
    expect(disabled.ok).toBe(true);
    if (disabled.ok) {
      expect(disabled.data.delivery_enabled).toBe(false);
      expect(disabled.data.delivery_radius_km).toBeNull();
      expect(disabled.data.delivery_fee).toBe(0);
    }
  });
});

describe.skipIf(!hasLiveSupabase)(
  "Phase 9: Delivery Eligibility, Non-Delivery & Out-of-Range Scenarios",
  () => {
    let adminClient: SupabaseClient;
    let customerClient: SupabaseClient;
    let providerUserId: string;
    let customerUserId: string;
    let providerId: string;
    let shopId: string;
    let vehicleId: string;
    const createdBookingIds: string[] = [];

    const shopLat = 30.3165;
    const shopLng = 78.0322;

    beforeAll(async () => {
      adminClient = createClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const ts = Date.now();
      const provEmail = `deliv.prov.${ts}@strada.local`;
      const custEmail = `deliv.cust.${ts}@strada.local`;

      const [{ data: pu }, { data: cu }] = await Promise.all([
        adminClient.auth.admin.createUser({
          email: provEmail,
          password: "VerifyPass123!",
          email_confirm: true,
        }),
        adminClient.auth.admin.createUser({
          email: custEmail,
          password: "VerifyPass123!",
          email_confirm: true,
        }),
      ]);

      providerUserId = pu.user!.id;
      customerUserId = cu.user!.id;

      await adminClient.from("profiles").upsert([
        { id: providerUserId, email: provEmail, full_name: "Delivery Provider", role: "provider" },
        { id: customerUserId, email: custEmail, full_name: "Delivery Customer", role: "customer" },
      ]);

      const { data: prov } = await adminClient
        .from("providers")
        .insert({
          user_id: providerUserId,
          business_name: "Delivery Test Fleet",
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
          name: "Delivery Test Shop",
          phone: "+91 9876543210",
          address_line: "Clock Tower",
          city: "Dehradun",
          state: "Uttarakhand",
          postal_code: "248001",
          country: "India",
          timezone: "Asia/Kolkata",
          latitude: shopLat,
          longitude: shopLng,
          delivery_enabled: true,
          delivery_radius_km: 5,
          delivery_fee: 250,
          verification_status: "approved",
          is_active: true,
        })
        .select("id")
        .single<{ id: string }>();
      shopId = shop!.id;

      const { data: vehicle } = await adminClient
        .from("vehicles")
        .insert({
          shop_id: shopId,
          provider_id: providerId,
          unit_identifier: `DLV-${ts}`,
          title: "Delivery Test Scooter",
          category: "scooter",
          make: "Honda",
          model: "Activa",
          year: 2025,
          transmission: "automatic",
          fuel_type: "petrol",
          seating_capacity: 2,
          daily_rate: 800,
          currency: "INR",
          is_active: true,
          is_moderated_disabled: false,
        })
        .select("id")
        .single<{ id: string }>();
      vehicleId = vehicle!.id;

      customerClient = createClient(SUPABASE_URL!, ANON_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await customerClient.auth.signInWithPassword({
        email: custEmail,
        password: "VerifyPass123!",
      });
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
      if (vehicleId) await adminClient.from("vehicles").delete().eq("id", vehicleId);
      if (shopId) await adminClient.from("rental_shops").delete().eq("id", shopId);
      if (providerId) await adminClient.from("providers").delete().eq("id", providerId);
      if (providerUserId) {
        await adminClient.from("profiles").delete().eq("id", providerUserId);
        await adminClient.auth.admin.deleteUser(providerUserId);
      }
      if (customerUserId) {
        await adminClient.from("profiles").delete().eq("id", customerUserId);
        await adminClient.auth.admin.deleteUser(customerUserId);
      }
    });

    it("approves in-range delivery on availability API and calculates server-side delivery fee on booking", async () => {
      const now = Date.now();
      const startIso = new Date(now + 70 * 86400 * 1000).toISOString();
      const endIso = new Date(now + 71 * 86400 * 1000).toISOString();
      // ~1.5 km from shop
      const nearLat = 30.328;
      const nearLng = 78.038;

      const req = new Request(
        `http://localhost/api/vehicles/${vehicleId}/availability?start_time=${encodeURIComponent(
          startIso
        )}&end_time=${encodeURIComponent(
          endIso
        )}&fulfillment_type=delivery&delivery_lat=${nearLat}&delivery_lng=${nearLng}`
      );
      const res = await availabilityGet(req, { params: Promise.resolve({ vehicleId }) });
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.available).toBe(true);
      expect(data.delivery_eligible).toBe(true);
      expect(data.distance_km).toBeLessThanOrEqual(5);
      expect(data.pricing.delivery_fee).toBe(250);
      expect(data.pricing.total_amount).toBe(1050);

      const { data: booking, error } = await customerClient.rpc("create_booking_atomic", {
        p_customer_id: customerUserId,
        p_vehicle_id: vehicleId,
        p_start_time: startIso,
        p_end_time: endIso,
        p_fulfillment_type: "delivery",
        p_delivery_address: "Near Clock Tower, Dehradun",
        p_delivery_lat: nearLat,
        p_delivery_lng: nearLng,
        p_payment_method: "pay_at_pickup",
      });

      expect(error).toBeNull();
      expect(booking.delivery_fee).toBe(250);
      expect(booking.total_amount).toBe(1050);
      createdBookingIds.push(booking.id);
    }, 20_000);

    it("rejects out-of-range delivery on both availability API and create_booking_atomic RPC", async () => {
      const startIso = new Date(Date.now() + 75 * 86400 * 1000).toISOString();
      const endIso = new Date(Date.now() + 76 * 86400 * 1000).toISOString();
      // ~25 km from shop (outside 5 km radius)
      const farLat = 30.52;
      const farLng = 78.15;

      const req = new Request(
        `http://localhost/api/vehicles/${vehicleId}/availability?start_time=${encodeURIComponent(
          startIso
        )}&end_time=${encodeURIComponent(
          endIso
        )}&fulfillment_type=delivery&delivery_lat=${farLat}&delivery_lng=${farLng}`
      );
      const res = await availabilityGet(req, { params: Promise.resolve({ vehicleId }) });
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.available).toBe(false);
      expect(data.reason).toBe("OUT_OF_DELIVERY_RADIUS");
      expect(data.delivery_eligible).toBe(false);
      expect(data.distance_km).toBeGreaterThan(5);

      const { error } = await customerClient.rpc("create_booking_atomic", {
        p_customer_id: customerUserId,
        p_vehicle_id: vehicleId,
        p_start_time: startIso,
        p_end_time: endIso,
        p_fulfillment_type: "delivery",
        p_delivery_address: "Far Outskirts, Dehradun",
        p_delivery_lat: farLat,
        p_delivery_lng: farLng,
        p_payment_method: "pay_at_pickup",
      });

      expect(error).not.toBeNull();
      expect(error?.code).toBe("22023");
      expect(error?.message).toContain("outside shop delivery radius");
    }, 20_000);

    it("rejects delivery when disabled by provider while shop pickup continues working independently", async () => {
      await adminClient
        .from("rental_shops")
        .update({ delivery_enabled: false })
        .eq("id", shopId);

      const now = Date.now();
      const startIso = new Date(now + 80 * 86400 * 1000).toISOString();
      const endIso = new Date(now + 81 * 86400 * 1000).toISOString();

      // 1. Delivery is rejected
      const delivReq = new Request(
        `http://localhost/api/vehicles/${vehicleId}/availability?start_time=${encodeURIComponent(
          startIso
        )}&end_time=${encodeURIComponent(endIso)}&fulfillment_type=delivery`
      );
      const delivRes = await availabilityGet(delivReq, {
        params: Promise.resolve({ vehicleId }),
      });
      const delivData = await delivRes.json();
      expect(delivData.available).toBe(false);
      expect(delivData.reason).toBe("DELIVERY_NOT_SUPPORTED");

      const { error: rpcDelivErr } = await customerClient.rpc("create_booking_atomic", {
        p_customer_id: customerUserId,
        p_vehicle_id: vehicleId,
        p_start_time: startIso,
        p_end_time: endIso,
        p_fulfillment_type: "delivery",
        p_delivery_address: "Clock Tower, Dehradun",
        p_delivery_lat: shopLat,
        p_delivery_lng: shopLng,
        p_payment_method: "pay_at_pickup",
      });
      expect(rpcDelivErr).not.toBeNull();
      expect(rpcDelivErr?.code).toBe("22023");

      // 2. Shop pickup continues working independently with zero delivery fee
      const pickupReq = new Request(
        `http://localhost/api/vehicles/${vehicleId}/availability?start_time=${encodeURIComponent(
          startIso
        )}&end_time=${encodeURIComponent(endIso)}&fulfillment_type=pickup`
      );
      const pickupRes = await availabilityGet(pickupReq, {
        params: Promise.resolve({ vehicleId }),
      });
      const pickupData = await pickupRes.json();
      expect(pickupData.available).toBe(true);
      expect(pickupData.pricing.delivery_fee).toBe(0);
      expect(pickupData.pricing.total_amount).toBe(800);

      const { data: pickupBooking, error: pickupErr } = await customerClient.rpc(
        "create_booking_atomic",
        {
          p_customer_id: customerUserId,
          p_vehicle_id: vehicleId,
          p_start_time: startIso,
          p_end_time: endIso,
          p_fulfillment_type: "pickup",
          p_delivery_address: null,
          p_delivery_lat: null,
          p_delivery_lng: null,
          p_payment_method: "pay_at_pickup",
        }
      );
      expect(pickupErr).toBeNull();
      expect(pickupBooking.fulfillment_type).toBe("pickup");
      expect(pickupBooking.delivery_fee).toBe(0);
      createdBookingIds.push(pickupBooking.id);
    }, 20_000);
  }
);
