import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  evaluateCustomerCancellation,
  resolveProviderTransition,
} from "@/lib/booking/state-machine";

function loadEnvLocalIntoProcess(): Record<string, string> {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const entries = fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const idx = line.indexOf("=");
      return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()] as const;
    });
  for (const [k, v] of entries) {
    if (!process.env[k]) {
      process.env[k] = v;
    }
  }
  return Object.fromEntries(entries);
}

loadEnvLocalIntoProcess();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasLiveSupabase = Boolean(SUPABASE_URL && ANON_KEY && SERVICE_ROLE_KEY);

async function signInAs(email: string, password: string): Promise<SupabaseClient> {
  const client = createClient(SUPABASE_URL!, ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return client;
}

function futureIso(daysFromNow: number, hourUtc = 10): string {
  const d = new Date(Date.now() + daysFromNow * 86_400_000);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d.toISOString();
}

describe.skipIf(!hasLiveSupabase)(
  "Pre-Phase 8 QA Part 2: PostGIS Search, Booking Concurrency & State Machine",
  () => {
    const adminSetup = createClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const ts = Date.now();
    const pw = "QaPart2Password123!";
    const originLat = 15.0;
    const originLng = 75.0;

    let searchGet: (req: Request) => Promise<Response>;

    let cust1Id: string;
    let cust2Id: string;
    let cust3Id: string;
    let provUserId: string;
    let provId: string;

    let cust1Client: SupabaseClient;
    let cust2Client: SupabaseClient;
    let cust3Client: SupabaseClient;
    let provClient: SupabaseClient;

    let shopNearId: string; // ~0 km, delivery_enabled = true
    let shopMidId: string; // ~8 km, delivery_enabled = false (pickup only)
    let shopFarId: string; // ~18 km, delivery_enabled = true
    let shopOutId: string; // ~35 km, delivery_enabled = true
    let shopUnapprovedId: string; // ~0 km, pending
    let createdShopIds: string[] = [];

    let vNearCarId: string;
    let vNearBikeId: string;
    let vMidCarId: string;
    let vFarCarId: string;
    let vOutCarId: string;
    let vUnapprovedCarId: string;

    const createdBookingIds: string[] = [];

    beforeAll(async () => {
      const searchRoute = await import("@/app/api/shops/search/route");
      searchGet = searchRoute.GET;

      const createUser = async (prefix: string) => {
        const { data, error } = await adminSetup.auth.admin.createUser({
          email: `${prefix}-${ts}@example.com`,
          password: pw,
          email_confirm: true,
        });
        if (error || !data.user) throw error ?? new Error("Failed to create user");
        return data.user;
      };

      const [u1, u2, u3, uProv] = await Promise.all([
        createUser("qa2-c1"),
        createUser("qa2-c2"),
        createUser("qa2-c3"),
        createUser("qa2-p1"),
      ]);

      cust1Id = u1.id;
      cust2Id = u2.id;
      cust3Id = u3.id;
      provUserId = uProv.id;

      const { data: provRow, error: provErr } = await adminSetup
        .from("providers")
        .insert({
          user_id: provUserId,
          business_name: "QA2 Provider",
          business_email: uProv.email!,
          business_phone: "9111111111",
          verification_status: "approved",
        })
        .select("id")
        .single();
      if (provErr || !provRow) throw provErr ?? new Error("Failed to insert provider");
      provId = provRow.id;

      const insertShop = async (
        name: string,
        lat: number,
        lng: number,
        deliveryEnabled: boolean,
        deliveryFee: number,
        verificationStatus: "approved" | "pending" = "approved"
      ) => {
        const { data, error } = await adminSetup
          .from("rental_shops")
          .insert({
            provider_id: provId,
            name,
            phone: "9111111111",
            address_line: "QA2 Test Road",
            city: "Hubballi",
            state: "KA",
            postal_code: "580001",
            country: "India",
            latitude: lat,
            longitude: lng,
            location: `SRID=4326;POINT(${lng} ${lat})`,
            delivery_enabled: deliveryEnabled,
            delivery_fee: deliveryFee,
            verification_status: verificationStatus,
            is_active: true,
          })
          .select("id")
          .single();
        if (error || !data) throw error ?? new Error(`Failed to create shop ${name}`);
        return data.id;
      };

      shopNearId = await insertShop(`QA2 Near Shop ${ts}`, 15.0, 75.0, true, 150, "approved");
      shopMidId = await insertShop(`QA2 Mid Shop ${ts}`, 15.072, 75.0, false, 0, "approved");
      shopFarId = await insertShop(`QA2 Far Shop ${ts}`, 15.162, 75.0, true, 200, "approved");
      shopOutId = await insertShop(`QA2 Out Shop ${ts}`, 15.315, 75.0, true, 250, "approved");
      shopUnapprovedId = await insertShop(`QA2 Pending Shop ${ts}`, 15.0, 75.0, true, 100, "pending");
      createdShopIds = [shopNearId, shopMidId, shopFarId, shopOutId, shopUnapprovedId];

      const insertVehicle = async (
        shopId: string,
        code: string,
        title: string,
        category: "car" | "bike",
        dailyRate: number,
        hourlyRate: number
      ) => {
        const { data, error } = await adminSetup
          .from("vehicles")
          .insert({
            shop_id: shopId,
            provider_id: provId,
            unit_identifier: `QA2-${code}-${ts}`,
            title,
            category,
            make: "TestMake",
            model: "TestModel",
            year: 2025,
            transmission: "automatic",
            fuel_type: "petrol",
            seating_capacity: category === "car" ? 5 : 2,
            hourly_rate: hourlyRate,
            daily_rate: dailyRate,
            is_active: true,
          })
          .select("id")
          .single();
        if (error || !data) throw error ?? new Error(`Failed to create vehicle ${code}`);
        return data.id;
      };

      vNearCarId = await insertVehicle(shopNearId, "NC", "QA2 Near Car", "car", 2000, 250);
      vNearBikeId = await insertVehicle(shopNearId, "NB", "QA2 Near Bike", "bike", 600, 80);
      vMidCarId = await insertVehicle(shopMidId, "MC", "QA2 Mid Car", "car", 1200, 150);
      vFarCarId = await insertVehicle(shopFarId, "FC", "QA2 Far Car", "car", 3500, 400);
      vOutCarId = await insertVehicle(shopOutId, "OC", "QA2 Out Car", "car", 1800, 200);
      vUnapprovedCarId = await insertVehicle(
        shopUnapprovedId,
        "UC",
        "QA2 Unapproved Car",
        "car",
        1000,
        100
      );

      [cust1Client, cust2Client, cust3Client, provClient] = await Promise.all([
        signInAs(u1.email!, pw),
        signInAs(u2.email!, pw),
        signInAs(u3.email!, pw),
        signInAs(uProv.email!, pw),
      ]);
    }, 30_000);

    afterAll(async () => {
      if (createdBookingIds.length > 0) {
        await adminSetup.from("payments").delete().in("booking_id", createdBookingIds);
        await adminSetup.from("booking_status_history").delete().in("booking_id", createdBookingIds);
        await adminSetup.from("bookings").delete().in("id", createdBookingIds);
      }
      const vehicleIds = [
        vNearCarId,
        vNearBikeId,
        vMidCarId,
        vFarCarId,
        vOutCarId,
        vUnapprovedCarId,
      ].filter(Boolean);
      if (vehicleIds.length > 0) {
        await adminSetup.from("bookings").delete().in("vehicle_id", vehicleIds);
        await adminSetup.from("vehicle_blocks").delete().in("vehicle_id", vehicleIds);
        await adminSetup.from("vehicles").delete().in("id", vehicleIds);
      }
      if (createdShopIds.length > 0) {
        await adminSetup.from("rental_shops").delete().in("id", createdShopIds);
      }
      if (provId) {
        await adminSetup.from("providers").delete().eq("id", provId);
      }
      await Promise.all(
        [cust1Id, cust2Id, cust3Id, provUserId]
          .filter(Boolean)
          .map((id) => adminSetup.auth.admin.deleteUser(id))
      );
    }, 30_000);

    // =========================================================================
    // LAYER 6 — PostGIS Location Discovery & Availability Accuracy
    // =========================================================================
    describe("Layer 6: PostGIS Search & Availability Filtering", () => {
      it("filters by radius boundaries (5, 10, 20, 50 km), excludes unapproved shops, and sorts ascending by distance_km", async () => {
        const callSearch = async (radiusKm: number) => {
          const res = await searchGet(
            new Request(
              `http://localhost/api/shops/search?lat=${originLat}&lng=${originLng}&radius_km=${radiusKm}`
            )
          );
          expect(res.status).toBe(200);
          const json = (await res.json()) as {
            shops: Array<{ shop_id: string; distance_km: number; available_vehicle_count: number }>;
          };
          return json.shops.filter((s) => createdShopIds.includes(s.shop_id));
        };

        const r5 = await callSearch(5);
        expect(r5.map((s) => s.shop_id)).toEqual([shopNearId]);
        expect(r5.some((s) => s.shop_id === shopUnapprovedId)).toBe(false);

        const r10 = await callSearch(10);
        expect(r10.map((s) => s.shop_id)).toEqual([shopNearId, shopMidId]);
        expect(r10[0].distance_km).toBeLessThanOrEqual(r10[1].distance_km);

        const r20 = await callSearch(20);
        expect(r20.map((s) => s.shop_id)).toEqual([shopNearId, shopMidId, shopFarId]);
        expect(r20[1].distance_km).toBeLessThan(r20[2].distance_km);

        const r50 = await callSearch(50);
        expect(r50.map((s) => s.shop_id)).toEqual([shopNearId, shopMidId, shopFarId, shopOutId]);
        for (let i = 1; i < r50.length; i++) {
          expect(r50[i - 1].distance_km).toBeLessThanOrEqual(r50[i].distance_km);
        }
      });

      it("rejects invalid coordinates, radius, price range, and partial date windows with 400", async () => {
        const invalidUrls = [
          `http://localhost/api/shops/search?lat=95&lng=75`,
          `http://localhost/api/shops/search?lat=15&lng=200`,
          `http://localhost/api/shops/search?lat=15&lng=75&radius_km=-5`,
          `http://localhost/api/shops/search?lat=15&lng=75&radius_km=0`,
          `http://localhost/api/shops/search?lat=abc&lng=75`,
          `http://localhost/api/shops/search?lat=15&lng=75&min_price=5000&max_price=1000`,
          `http://localhost/api/shops/search?lat=15&lng=75&start_time=${encodeURIComponent(futureIso(5))}`,
        ];

        for (const url of invalidUrls) {
          const res = await searchGet(new Request(url));
          expect(res.status).toBe(400);
        }
      });

      it("excludes vehicles with overlapping bookings for a specified date range and updates available_vehicle_count", async () => {
        const start = futureIso(10);
        const end = futureIso(12);

        const { data: booking, error } = await cust1Client.rpc("create_booking_atomic", {
          p_customer_id: cust1Id,
          p_vehicle_id: vNearCarId,
          p_start_time: start,
          p_end_time: end,
          p_fulfillment_type: "pickup",
          p_payment_method: "pay_at_pickup",
        });
        expect(error).toBeNull();
        createdBookingIds.push(booking.id);

        const res = await searchGet(
          new Request(
            `http://localhost/api/shops/search?lat=${originLat}&lng=${originLng}&radius_km=5&start_time=${encodeURIComponent(start)}&end_time=${encodeURIComponent(end)}`
          )
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as {
          shops: Array<{
            shop_id: string;
            available_vehicle_count: number;
            vehicles: Array<{ id: string }>;
          }>;
        };
        const near = json.shops.find((s) => s.shop_id === shopNearId);
        expect(near).toBeDefined();
        expect(near!.available_vehicle_count).toBe(1);
        expect(near!.vehicles.map((v) => v.id)).toEqual([vNearBikeId]);
      });

      it("excludes active rentals covering NOW() when Explore search omits dates", async () => {
        const activeStart = new Date(Date.now() - 2 * 3_600_000).toISOString();
        const activeEnd = new Date(Date.now() + 22 * 3_600_000).toISOString();

        const { data: activeBooking, error } = await adminSetup
          .from("bookings")
          .insert({
            booking_reference: `QA2-ACT-${ts}`,
            customer_id: cust1Id,
            vehicle_id: vMidCarId,
            shop_id: shopMidId,
            provider_id: provId,
            start_time: activeStart,
            end_time: activeEnd,
            status: "active",
            fulfillment_type: "pickup",
            base_amount: 1200,
            delivery_fee: 0,
            total_amount: 1200,
          })
          .select("id")
          .single();
        expect(error).toBeNull();
        createdBookingIds.push(activeBooking!.id);

        const res = await searchGet(
          new Request(
            `http://localhost/api/shops/search?lat=${originLat}&lng=${originLng}&radius_km=10`
          )
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as {
          shops: Array<{ shop_id: string; vehicles: Array<{ id: string }> }>;
        };
        const mid = json.shops.find((s) => s.shop_id === shopMidId);
        expect(mid).toBeUndefined();
      });

      it("keeps terminal non-blocking statuses (no_show, cancelled_*, expired, completed) discoverable and bookable", async () => {
        const start = futureIso(20);
        const end = futureIso(22);
        const terminalStatuses = [
          "no_show",
          "cancelled_by_customer",
          "cancelled_by_provider",
          "expired",
          "completed",
        ] as const;

        for (let i = 0; i < terminalStatuses.length; i++) {
          const { data, error } = await adminSetup
            .from("bookings")
            .insert({
              booking_reference: `QA2-TERM-${i}-${ts}`,
              customer_id: cust2Id,
              vehicle_id: vFarCarId,
              shop_id: shopFarId,
              provider_id: provId,
              start_time: start,
              end_time: end,
              status: terminalStatuses[i],
              fulfillment_type: "pickup",
              base_amount: 7000,
              delivery_fee: 0,
              total_amount: 7000,
            })
            .select("id")
            .single();
          expect(error).toBeNull();
          createdBookingIds.push(data!.id);
        }

        const res = await searchGet(
          new Request(
            `http://localhost/api/shops/search?lat=${originLat}&lng=${originLng}&radius_km=20&start_time=${encodeURIComponent(start)}&end_time=${encodeURIComponent(end)}`
          )
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as {
          shops: Array<{ shop_id: string; vehicles: Array<{ id: string }> }>;
        };
        const far = json.shops.find((s) => s.shop_id === shopFarId);
        expect(far).toBeDefined();
        expect(far!.vehicles.map((v) => v.id)).toContain(vFarCarId);

        const { data: rebook, error: rebookErr } = await cust3Client.rpc("create_booking_atomic", {
          p_customer_id: cust3Id,
          p_vehicle_id: vFarCarId,
          p_start_time: start,
          p_end_time: end,
          p_fulfillment_type: "pickup",
          p_payment_method: "pay_at_pickup",
        });
        expect(rebookErr).toBeNull();
        createdBookingIds.push(rebook.id);
      });

      it("applies combined filters (category + min_price + max_price + delivery_only + dates)", async () => {
        const start = futureIso(25);
        const end = futureIso(26);
        const res = await searchGet(
          new Request(
            `http://localhost/api/shops/search?lat=${originLat}&lng=${originLng}&radius_km=25&category=car&min_price=1500&max_price=2500&delivery_only=true&start_time=${encodeURIComponent(start)}&end_time=${encodeURIComponent(end)}`
          )
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as {
          shops: Array<{ shop_id: string; vehicles: Array<{ id: string }> }>;
        };
        const matched = json.shops.filter((s) => createdShopIds.includes(s.shop_id));
        expect(matched.map((s) => s.shop_id)).toEqual([shopNearId]);
        expect(matched[0].vehicles.map((v) => v.id)).toEqual([vNearCarId]);
      });
    });

    // =========================================================================
    // LAYER 7 — Booking Engine, Pricing, Concurrency & State Machine
    // =========================================================================
    describe("Layer 7: Booking Engine, Pricing, Concurrency & State Machine", () => {
      it("computes pricing strictly on the server from DB vehicle/shop rates", async () => {
        const start = futureIso(28, 10);
        const end = futureIso(30, 10); // exactly 48h = 2 days

        const { data: booking, error } = await cust1Client.rpc("create_booking_atomic", {
          p_customer_id: cust1Id,
          p_vehicle_id: vNearCarId,
          p_start_time: start,
          p_end_time: end,
          p_fulfillment_type: "delivery",
          p_delivery_address: "42 MG Road, Hubballi",
          p_delivery_lat: 15.01,
          p_delivery_lng: 75.01,
          p_payment_method: "pay_at_pickup",
        });

        expect(error).toBeNull();
        createdBookingIds.push(booking.id);
        expect(Number(booking.base_amount)).toBe(4000);
        expect(Number(booking.delivery_fee)).toBe(150);
        expect(Number(booking.total_amount)).toBe(4150);
      });

      it("rejects invalid dates and delivery requests on pickup-only shops", async () => {
        const pastStart = new Date(Date.now() - 3_600_000).toISOString();
        const futureEnd = futureIso(31);

        const { error: pastErr } = await cust1Client.rpc("create_booking_atomic", {
          p_customer_id: cust1Id,
          p_vehicle_id: vNearBikeId,
          p_start_time: pastStart,
          p_end_time: futureEnd,
          p_fulfillment_type: "pickup",
          p_payment_method: "pay_at_pickup",
        });
        expect(pastErr?.code).toBe("22023");

        const { error: reversedErr } = await cust1Client.rpc("create_booking_atomic", {
          p_customer_id: cust1Id,
          p_vehicle_id: vNearBikeId,
          p_start_time: futureIso(32),
          p_end_time: futureIso(31),
          p_fulfillment_type: "pickup",
          p_payment_method: "pay_at_pickup",
        });
        expect(reversedErr?.code).toBe("22023");

        const { error: deliveryErr } = await cust1Client.rpc("create_booking_atomic", {
          p_customer_id: cust1Id,
          p_vehicle_id: vMidCarId, // shopMid has delivery_enabled = false
          p_start_time: futureIso(31),
          p_end_time: futureIso(32),
          p_fulfillment_type: "delivery",
          p_delivery_address: "100 Test St",
          p_payment_method: "pay_at_pickup",
        });
        expect(deliveryErr?.code).toBe("22023");
      });

      it("prevents double-booking in a 3-way simultaneous Promise.all race condition", async () => {
        const start = futureIso(34);
        const end = futureIso(36);

        const results = await Promise.all([
          cust1Client.rpc("create_booking_atomic", {
            p_customer_id: cust1Id,
            p_vehicle_id: vNearBikeId,
            p_start_time: start,
            p_end_time: end,
            p_fulfillment_type: "pickup",
            p_payment_method: "pay_at_pickup",
          }),
          cust2Client.rpc("create_booking_atomic", {
            p_customer_id: cust2Id,
            p_vehicle_id: vNearBikeId,
            p_start_time: start,
            p_end_time: end,
            p_fulfillment_type: "pickup",
            p_payment_method: "pay_at_pickup",
          }),
          cust3Client.rpc("create_booking_atomic", {
            p_customer_id: cust3Id,
            p_vehicle_id: vNearBikeId,
            p_start_time: start,
            p_end_time: end,
            p_fulfillment_type: "pickup",
            p_payment_method: "pay_at_pickup",
          }),
        ]);

        const successes = results.filter((r) => !r.error && r.data);
        const conflicts = results.filter((r) => r.error?.code === "23P01");

        expect(successes).toHaveLength(1);
        expect(conflicts).toHaveLength(2);
        createdBookingIds.push(successes[0].data.id);
      });

      it("blocks all 4 overlap geometries while allowing adjacent [) intervals", async () => {
        const baseStart = futureIso(40, 10);
        const baseEnd = futureIso(42, 10);

        const { data: baseBooking, error: baseErr } = await cust1Client.rpc(
          "create_booking_atomic",
          {
            p_customer_id: cust1Id,
            p_vehicle_id: vOutCarId,
            p_start_time: baseStart,
            p_end_time: baseEnd,
            p_fulfillment_type: "pickup",
            p_payment_method: "pay_at_pickup",
          }
        );
        expect(baseErr).toBeNull();
        createdBookingIds.push(baseBooking.id);

        const overlappingWindows = [
          [futureIso(39, 10), futureIso(41, 10)], // partial start
          [futureIso(41, 10), futureIso(43, 10)], // partial end
          [futureIso(40, 12), futureIso(41, 12)], // enclosed
          [futureIso(39, 10), futureIso(43, 10)], // enclosing
        ];

        for (const [s, e] of overlappingWindows) {
          const { error } = await cust2Client.rpc("create_booking_atomic", {
            p_customer_id: cust2Id,
            p_vehicle_id: vOutCarId,
            p_start_time: s,
            p_end_time: e,
            p_fulfillment_type: "pickup",
            p_payment_method: "pay_at_pickup",
          });
          expect(error?.code).toBe("23P01");
        }

        // Adjacent [) interval: existing_end === new_start
        const { data: adjBooking, error: adjErr } = await cust2Client.rpc(
          "create_booking_atomic",
          {
            p_customer_id: cust2Id,
            p_vehicle_id: vOutCarId,
            p_start_time: baseEnd,
            p_end_time: futureIso(44, 10),
            p_fulfillment_type: "pickup",
            p_payment_method: "pay_at_pickup",
          }
        );
        expect(adjErr).toBeNull();
        createdBookingIds.push(adjBooking.id);
      });

      it("enforces booking state machine transitions and prevents direct customer status tampering via RLS", async () => {
        expect(resolveProviderTransition("pending", "confirm")).toEqual({
          ok: true,
          nextStatus: "confirmed",
        });
        expect(resolveProviderTransition("pending", "start").ok).toBe(false);
        expect(resolveProviderTransition("completed", "confirm").ok).toBe(false);
        expect(resolveProviderTransition("cancelled_by_customer", "start").ok).toBe(false);
        expect(
          evaluateCustomerCancellation("pending", futureIso(5)).ok
        ).toBe(true);
        expect(
          evaluateCustomerCancellation("active", futureIso(5)).ok
        ).toBe(false);

        const { data: b, error: createErr } = await cust1Client.rpc("create_booking_atomic", {
          p_customer_id: cust1Id,
          p_vehicle_id: vNearBikeId,
          p_start_time: futureIso(50),
          p_end_time: futureIso(51),
          p_fulfillment_type: "pickup",
          p_payment_method: "pay_at_pickup",
        });
        expect(createErr).toBeNull();
        createdBookingIds.push(b.id);

        // Customer cannot directly UPDATE booking status to 'confirmed' via PostgREST RLS
        const { data: tampered } = await cust1Client
          .from("bookings")
          .update({ status: "confirmed" })
          .eq("id", b.id)
          .select("id, status");
        expect(tampered ?? []).toHaveLength(0);

        // Verify booking_status_history recorded initial pending row
        const { data: history } = await adminSetup
          .from("booking_status_history")
          .select("from_status, to_status")
          .eq("booking_id", b.id);
        expect(history?.length ?? 0).toBeGreaterThanOrEqual(1);
        expect(history![0].to_status).toBe("pending");
      });

      it("preserves exact UTC instant across timezone-offset ISO-8601 inputs", async () => {
        const d = new Date(Date.now() + 55 * 86_400_000);
        const yyyy = d.getUTCFullYear();
        const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
        const dd = String(d.getUTCDate()).padStart(2, "0");

        const istStart = `${yyyy}-${mm}-${dd}T15:30:00+05:30`; // 10:00:00Z
        const nextD = new Date(d.getTime() + 86_400_000);
        const nyyyy = nextD.getUTCFullYear();
        const nmm = String(nextD.getUTCMonth() + 1).padStart(2, "0");
        const ndd = String(nextD.getUTCDate()).padStart(2, "0");
        const istEnd = `${nyyyy}-${nmm}-${ndd}T15:30:00+05:30`;

        const { data: b, error } = await cust1Client.rpc("create_booking_atomic", {
          p_customer_id: cust1Id,
          p_vehicle_id: vNearBikeId,
          p_start_time: istStart,
          p_end_time: istEnd,
          p_fulfillment_type: "pickup",
          p_payment_method: "pay_at_pickup",
        });
        expect(error).toBeNull();
        createdBookingIds.push(b.id);
        expect(Date.parse(b.start_time)).toBe(Date.parse(istStart));
        expect(Date.parse(b.end_time)).toBe(Date.parse(istEnd));
      });
    });

    describe("Layer 8 Regressions: Customer Join Visibility & Scoped Provider Privacy", () => {
      it("returns non-null vehicles and rental_shops on customer bookings even when vehicle is later deactivated, while keeping public.providers blocked", async () => {
        const { data: b, error: createErr } = await cust1Client.rpc("create_booking_atomic", {
          p_customer_id: cust1Id,
          p_vehicle_id: vOutCarId,
          p_start_time: futureIso(60),
          p_end_time: futureIso(61),
          p_fulfillment_type: "pickup",
          p_payment_method: "pay_at_pickup",
        });
        expect(createErr).toBeNull();
        createdBookingIds.push(b.id);

        // Deactivate vehicle after booking
        await adminSetup.from("vehicles").update({ is_active: false }).eq("id", vOutCarId);

        const { data: rows, error: joinErr } = await cust1Client
          .from("bookings")
          .select("id, vehicles(id, title, make, model, unit_identifier), rental_shops(id, name, city)")
          .eq("id", b.id)
          .returns<
            Array<{
              id: string;
              vehicles: { id: string; title: string; make: string; model: string; unit_identifier: string } | null;
              rental_shops: { id: string; name: string; city: string } | null;
            }>
          >()
          .single();

        expect(joinErr).toBeNull();
        expect(rows?.vehicles).not.toBeNull();
        expect(rows?.vehicles?.title).toBe("QA2 Out Car");
        expect(rows?.rental_shops).not.toBeNull();
        expect(rows?.rental_shops?.name).toContain("QA2 Out Shop");

        // Restore active flag
        await adminSetup.from("vehicles").update({ is_active: true }).eq("id", vOutCarId);

        // Direct SELECT on public.providers remains blocked for customers & anon
        const anonClient = createClient(SUPABASE_URL!, ANON_KEY!, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const [{ data: custProv }, { data: anonProv }] = await Promise.all([
          cust1Client.from("providers").select("id").eq("id", provId),
          anonClient.from("providers").select("id").eq("id", provId),
        ]);
        expect(custProv ?? []).toHaveLength(0);
        expect(anonProv ?? []).toHaveLength(0);
      });

      it("blocks direct provider SELECT on unrelated customer profiles while scoped booking lookup exposes handover contact only", async () => {
        // Provider cannot read customer profiles directly via PostgREST RLS
        const { data: directProfiles } = await provClient
          .from("profiles")
          .select("id, email, role")
          .in("id", [cust1Id, cust2Id]);
        expect(directProfiles ?? []).toHaveLength(0);

        // Scoped admin enrichment only returns minimal contact fields for owned bookings
        const { data: ownedBookings } = await provClient
          .from("bookings")
          .select("id, customer_id")
          .eq("provider_id", provId)
          .limit(5);
        expect((ownedBookings ?? []).length).toBeGreaterThan(0);

        const scopedCustomerIds = Array.from(
          new Set((ownedBookings ?? []).map((row: { customer_id: string }) => row.customer_id))
        );
        const { data: scopedProfiles } = await adminSetup
          .from("profiles")
          .select("id, full_name, email, phone")
          .in("id", scopedCustomerIds);
        expect((scopedProfiles ?? []).length).toBeGreaterThan(0);
        expect(scopedProfiles![0]).not.toHaveProperty("role");
        expect(scopedProfiles![0]).not.toHaveProperty("is_suspended");
      });
    });
  }
);
