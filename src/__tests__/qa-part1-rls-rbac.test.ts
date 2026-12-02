import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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
        return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()];
      })
  );
}

const env = { ...loadEnvLocal(), ...process.env };
const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;

const hasLiveSupabase = Boolean(SUPABASE_URL && ANON_KEY && SERVICE_ROLE_KEY);

async function signInAs(email: string, password: string): Promise<SupabaseClient> {
  const client = createClient(SUPABASE_URL!, ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return client;
}

describe.skipIf(!hasLiveSupabase)("Pre-Phase 8 QA Part 1: Live RLS, RBAC & Inventory Integrity", () => {
  const adminSetup = createClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const anonClient = createClient(SUPABASE_URL!, ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const ts = Date.now();
  const pw = "QaTestPassword123!";

  let custAId: string;
  let custBId: string;
  let provAUserId: string;
  let provBUserId: string;
  let provPendingUserId: string;

  let provAId: string;
  let provBId: string;
  let provPendingId: string;

  let shopAApprovedId: string;
  let shopAPendingId: string;
  let vehicleAActiveId: string;
  let vehicleAInactiveId: string;
  let blockAId: string;
  let bookingCustAId: string;
  let privateDocPath: string;

  let custAClient: SupabaseClient;
  let custBClient: SupabaseClient;
  let provAClient: SupabaseClient;
  let provBClient: SupabaseClient;
  let provPendingClient: SupabaseClient;

  beforeAll(async () => {
    const createUser = async (prefix: string) => {
      const { data, error } = await adminSetup.auth.admin.createUser({
        email: `${prefix}-${ts}@example.com`,
        password: pw,
        email_confirm: true,
      });
      if (error || !data.user) throw error ?? new Error("Failed to create user");
      return data.user;
    };

    const [uCA, uCB, uPA, uPB, uPP] = await Promise.all([
      createUser("qa-ca"),
      createUser("qa-cb"),
      createUser("qa-pa"),
      createUser("qa-pb"),
      createUser("qa-pp"),
    ]);

    custAId = uCA.id;
    custBId = uCB.id;
    provAUserId = uPA.id;
    provBUserId = uPB.id;
    provPendingUserId = uPP.id;

    provAId = (
      await adminSetup
        .from("providers")
        .insert({
          user_id: provAUserId,
          business_name: "QA Provider A",
          business_email: uPA.email!,
          business_phone: "9000000101",
          verification_status: "approved",
        })
        .select("id")
        .single()
    ).data!.id;

    provBId = (
      await adminSetup
        .from("providers")
        .insert({
          user_id: provBUserId,
          business_name: "QA Provider B",
          business_email: uPB.email!,
          business_phone: "9000000102",
          verification_status: "approved",
        })
        .select("id")
        .single()
    ).data!.id;

    provPendingId = (
      await adminSetup
        .from("providers")
        .insert({
          user_id: provPendingUserId,
          business_name: "QA Pending Provider",
          business_email: uPP.email!,
          business_phone: "9000000103",
          verification_status: "pending",
        })
        .select("id")
        .single()
    ).data!.id;

    shopAApprovedId = (
      await adminSetup
        .from("rental_shops")
        .insert({
          provider_id: provAId,
          name: "QA Approved Shop A",
          phone: "9000000101",
          address_line: "100 QA Ave",
          city: "Bengaluru",
          state: "KA",
          postal_code: "560001",
          country: "India",
          latitude: 12.9716,
          longitude: 77.5946,
          location: "SRID=4326;POINT(77.5946 12.9716)",
          verification_status: "approved",
          is_active: true,
        })
        .select("id")
        .single()
    ).data!.id;

    shopAPendingId = (
      await adminSetup
        .from("rental_shops")
        .insert({
          provider_id: provAId,
          name: "QA Pending Shop A",
          phone: "9000000101",
          address_line: "101 QA Ave",
          city: "Bengaluru",
          state: "KA",
          postal_code: "560001",
          country: "India",
          latitude: 12.9716,
          longitude: 77.5946,
          location: "SRID=4326;POINT(77.5946 12.9716)",
          verification_status: "pending",
          is_active: true,
        })
        .select("id")
        .single()
    ).data!.id;

    vehicleAActiveId = (
      await adminSetup
        .from("vehicles")
        .insert({
          shop_id: shopAApprovedId,
          provider_id: provAId,
          unit_identifier: `QA-ACT-${ts}`,
          title: "QA Active Car",
          category: "car",
          make: "Honda",
          model: "City",
          year: 2024,
          transmission: "automatic",
          fuel_type: "petrol",
          seating_capacity: 5,
          daily_rate: 2000,
          is_active: true,
        })
        .select("id")
        .single()
    ).data!.id;

    vehicleAInactiveId = (
      await adminSetup
        .from("vehicles")
        .insert({
          shop_id: shopAApprovedId,
          provider_id: provAId,
          unit_identifier: `QA-INA-${ts}`,
          title: "QA Inactive Car",
          category: "car",
          make: "Honda",
          model: "Amaze",
          year: 2024,
          transmission: "manual",
          fuel_type: "petrol",
          seating_capacity: 5,
          daily_rate: 1500,
          is_active: false,
        })
        .select("id")
        .single()
    ).data!.id;

    blockAId = (
      await adminSetup
        .from("vehicle_blocks")
        .insert({
          vehicle_id: vehicleAActiveId,
          provider_id: provAId,
          start_time: "2027-02-01T10:00:00Z",
          end_time: "2027-02-02T10:00:00Z",
          reason: "QA Maintenance",
          created_by: provAUserId,
        })
        .select("id")
        .single()
    ).data!.id;

    [custAClient, custBClient, provAClient, provBClient, provPendingClient] = await Promise.all([
      signInAs(uCA.email!, pw),
      signInAs(uCB.email!, pw),
      signInAs(uPA.email!, pw),
      signInAs(uPB.email!, pw),
      signInAs(uPP.email!, pw),
    ]);

    const bookingRes = await custAClient.rpc("create_booking_atomic", {
      p_customer_id: custAId,
      p_vehicle_id: vehicleAActiveId,
      p_start_time: "2027-03-01T10:00:00Z",
      p_end_time: "2027-03-02T10:00:00Z",
      p_fulfillment_type: "pickup",
      p_payment_method: "pay_at_pickup",
    });
    if (bookingRes.error) throw bookingRes.error;
    bookingCustAId = bookingRes.data.id;

    privateDocPath = `${provAUserId}/qa-doc-${ts}.pdf`;
    await provAClient.storage
      .from("provider-documents")
      .upload(privateDocPath, Buffer.from("%PDF-1.4 QA test"), { contentType: "application/pdf" });
  }, 30_000);

  afterAll(async () => {
    if (privateDocPath) {
      await adminSetup.storage.from("provider-documents").remove([privateDocPath]);
    }
    if (bookingCustAId) {
      await adminSetup.from("payments").delete().eq("booking_id", bookingCustAId);
      await adminSetup.from("booking_status_history").delete().eq("booking_id", bookingCustAId);
      await adminSetup.from("bookings").delete().eq("id", bookingCustAId);
    }
    if (blockAId) await adminSetup.from("vehicle_blocks").delete().eq("id", blockAId);
    if (vehicleAActiveId) await adminSetup.from("vehicles").delete().eq("id", vehicleAActiveId);
    if (vehicleAInactiveId) await adminSetup.from("vehicles").delete().eq("id", vehicleAInactiveId);
    if (shopAApprovedId) await adminSetup.from("rental_shops").delete().eq("id", shopAApprovedId);
    if (shopAPendingId) await adminSetup.from("rental_shops").delete().eq("id", shopAPendingId);
    if (provAId) await adminSetup.from("providers").delete().eq("id", provAId);
    if (provBId) await adminSetup.from("providers").delete().eq("id", provBId);
    if (provPendingId) await adminSetup.from("providers").delete().eq("id", provPendingId);
    for (const id of [custAId, custBId, provAUserId, provBUserId, provPendingUserId]) {
      if (id) await adminSetup.auth.admin.deleteUser(id);
    }
  }, 30_000);

  it("blocks customer from self-escalating role to admin or modifying is_suspended", async () => {
    const roleRes = await custAClient
      .from("profiles")
      .update({ role: "admin" })
      .eq("id", custAId)
      .select("role");
    expect(roleRes.error).not.toBeNull();

    const suspRes = await custAClient
      .from("profiles")
      .update({ is_suspended: true })
      .eq("id", custAId);
    expect(suspRes.error).not.toBeNull();
  });

  it("blocks pending provider from self-approving or inserting an approved provider row", async () => {
    const selfApprove = await provPendingClient
      .from("providers")
      .update({ verification_status: "approved" })
      .eq("id", provPendingId);
    expect(selfApprove.error).not.toBeNull();

    const insertApproved = await custBClient.from("providers").insert({
      user_id: custBId,
      business_name: "Spoof Approved",
      business_email: "spoof@example.com",
      business_phone: "9999999999",
      verification_status: "approved",
    });
    expect(insertApproved.error).not.toBeNull();
  });

  it("blocks provider from self-approving own shop or un-moderating disabled vehicle", async () => {
    const selfApproveShop = await provAClient
      .from("rental_shops")
      .update({ verification_status: "approved" })
      .eq("id", shopAPendingId)
      .select("verification_status");
    expect(selfApproveShop.error).not.toBeNull();

    await adminSetup
      .from("vehicles")
      .update({ is_moderated_disabled: true })
      .eq("id", vehicleAActiveId);

    try {
      const unModerate = await provAClient
        .from("vehicles")
        .update({ is_moderated_disabled: false })
        .eq("id", vehicleAActiveId)
        .select("is_moderated_disabled");
      expect(unModerate.error).not.toBeNull();
    } finally {
      await adminSetup
        .from("vehicles")
        .update({ is_moderated_disabled: false })
        .eq("id", vehicleAActiveId);
    }
  });

  it("enforces cross-provider isolation on shops, vehicles, and vehicle_blocks", async () => {
    const readPendingShop = await provBClient
      .from("rental_shops")
      .select("id")
      .eq("id", shopAPendingId);
    expect(readPendingShop.data).toEqual([]);

    const updateShop = await provBClient
      .from("rental_shops")
      .update({ name: "Hijacked" })
      .eq("id", shopAApprovedId)
      .select("id");
    expect(updateShop.data).toEqual([]);

    const updateVehicle = await provBClient
      .from("vehicles")
      .update({ daily_rate: 1 })
      .eq("id", vehicleAActiveId)
      .select("id");
    expect(updateVehicle.data).toEqual([]);

    const readBlock = await provBClient
      .from("vehicle_blocks")
      .select("id")
      .eq("id", blockAId);
    expect(readBlock.data).toEqual([]);
  });

  it("enforces cross-customer booking and payment isolation + blocks client payment writes", async () => {
    const readOtherBooking = await custBClient
      .from("bookings")
      .select("id")
      .eq("id", bookingCustAId);
    expect(readOtherBooking.data).toEqual([]);

    const readOtherPayment = await custBClient
      .from("payments")
      .select("id")
      .eq("booking_id", bookingCustAId);
    expect(readOtherPayment.data).toEqual([]);

    const updatePayment = await custAClient
      .from("payments")
      .update({ status: "paid" })
      .eq("booking_id", bookingCustAId)
      .select("id");
    expect(updatePayment.data ?? []).toEqual([]);
  });

  it("hides pending shops and inactive vehicles from public search_nearby_shops RPC", async () => {
    const { data, error } = await anonClient.rpc("search_nearby_shops", {
      p_lat: 12.9716,
      p_lng: 77.5946,
      p_radius_km: 10,
    });
    expect(error).toBeNull();
    const rows = (data ?? []) as Array<{ shop_id: string; available_vehicle_count: number }>;
    const foundPending = rows.some((r) => r.shop_id === shopAPendingId);
    const approvedRow = rows.find((r) => r.shop_id === shopAApprovedId);
    expect(foundPending).toBe(false);
    expect(approvedRow?.available_vehicle_count).toBe(1);
  });

  it("protects private provider-documents storage from anon and other users", async () => {
    const anonDownload = await anonClient.storage
      .from("provider-documents")
      .download(privateDocPath);
    expect(anonDownload.error).not.toBeNull();

    const otherDownload = await custBClient.storage
      .from("provider-documents")
      .download(privateDocPath);
    expect(otherDownload.error).not.toBeNull();

    const ownerDownload = await provAClient.storage
      .from("provider-documents")
      .download(privateDocPath);
    expect(ownerDownload.error).toBeNull();
  });

  it("syncs PostGIS location when shop coordinates are updated and blocks deleting vehicle with active booking", async () => {
    // Move shopAApprovedId ~25 km north (13.20, 77.5946)
    const { error: moveErr } = await provAClient
      .from("rental_shops")
      .update({ latitude: 13.2, longitude: 77.5946 })
      .eq("id", shopAApprovedId);
    expect(moveErr).toBeNull();

    // 10 km search from 12.9716, 77.5946 should no longer find shopAApprovedId
    const { data: near10 } = await anonClient.rpc("search_nearby_shops", {
      p_lat: 12.9716,
      p_lng: 77.5946,
      p_radius_km: 10,
    });
    expect(((near10 ?? []) as Array<{ shop_id: string }>).some((r) => r.shop_id === shopAApprovedId)).toBe(false);

    // Deleting vehicle with active/pending booking is blocked by FK RESTRICT
    const { error: delErr } = await provAClient
      .from("vehicles")
      .delete()
      .eq("id", vehicleAActiveId);
    expect(delErr).not.toBeNull();
  });
});
