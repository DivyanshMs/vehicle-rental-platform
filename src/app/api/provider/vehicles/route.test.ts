import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireApiAuth = vi.fn();
const mockCreateSupabaseServerClient = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireApiAuth: (...args: unknown[]) => mockRequireApiAuth(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => mockCreateSupabaseServerClient(),
}));

import { DELETE, PATCH } from "./[vehicleId]/route";
import { POST } from "./route";

describe("Provider Vehicles API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks unapproved provider from creating a vehicle", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: { code: "PROVIDER_NOT_APPROVED" } }), {
        status: 403,
      }),
    });

    const req = new Request("http://localhost/api/provider/vehicles", {
      method: "POST",
      body: JSON.stringify({}),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("blocks creating a vehicle in another provider's shop", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: { userId: "u1", provider: { id: "prov-1", verification_status: "approved" } },
    });

    mockCreateSupabaseServerClient.mockResolvedValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
      }),
    });

    const req = new Request("http://localhost/api/provider/vehicles", {
      method: "POST",
      body: JSON.stringify({
        shop_id: "other-providers-shop",
        unit_identifier: "KA-01-XX-9999",
        title: "Test Car",
        category: "car",
        make: "Honda",
        model: "Jazz",
        year: 2024,
        transmission: "manual",
        fuel_type: "petrol",
        seating_capacity: 5,
        daily_rate: 1500,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("returns 404 when provider attempts to edit another provider's vehicle", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: { userId: "u1", provider: { id: "prov-1", verification_status: "approved" } },
    });

    mockCreateSupabaseServerClient.mockResolvedValue({
      from: (table: string) => {
        if (table === "rental_shops") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { id: "shop-1" }, error: null }),
                }),
              }),
            }),
          };
        }
        return {
          update: () => ({
            eq: () => ({
              eq: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        };
      },
    });

    const req = new Request("http://localhost/api/provider/vehicles/other-v", {
      method: "PATCH",
      body: JSON.stringify({
        shop_id: "shop-1",
        unit_identifier: "KA-01-XX-9999",
        title: "Test Car",
        category: "car",
        make: "Honda",
        model: "Jazz",
        year: 2024,
        transmission: "manual",
        fuel_type: "petrol",
        seating_capacity: 5,
        daily_rate: 1500,
      }),
    });

    const res = await PATCH(req, { params: Promise.resolve({ vehicleId: "other-v" }) });
    expect(res.status).toBe(404);
  });

  it("prevents deleting a vehicle with active bookings (409)", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: { userId: "u1", provider: { id: "prov-1", verification_status: "approved" } },
    });

    mockCreateSupabaseServerClient.mockResolvedValue({
      from: (table: string) => {
        if (table === "vehicles") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { id: "v1" }, error: null }),
                }),
              }),
            }),
          };
        }
        if (table === "bookings") {
          return {
            select: () => ({
              eq: () => ({
                in: async () => ({ count: 1, error: null }),
              }),
            }),
          };
        }
        return {};
      },
    });

    const req = new Request("http://localhost/api/provider/vehicles/v1", { method: "DELETE" });
    const res = await DELETE(req, { params: Promise.resolve({ vehicleId: "v1" }) });
    expect(res.status).toBe(409);
  });

  it("cleans up vehicle-images storage objects when deleting a vehicle with 0 bookings", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: { userId: "u1", provider: { id: "prov-1", verification_status: "approved" } },
    });

    const removedPaths: string[][] = [];
    let bookingChecks = 0;

    mockCreateSupabaseServerClient.mockResolvedValue({
      from: (table: string) => {
        if (table === "vehicles") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { id: "v1" }, error: null }),
                }),
              }),
            }),
            delete: () => ({
              eq: () => ({
                eq: async () => ({ error: null }),
              }),
            }),
          };
        }
        if (table === "bookings") {
          bookingChecks++;
          if (bookingChecks === 1) {
            return {
              select: () => ({
                eq: () => ({
                  in: async () => ({ count: 0, error: null }),
                }),
              }),
            };
          }
          return {
            select: () => ({
              eq: async () => ({ count: 0, error: null }),
            }),
          };
        }
        if (table === "vehicle_images") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  returns: async () => ({ data: [{ storage_path: "prov-1/s1/v1/photo.jpg" }] }),
                }),
              }),
            }),
          };
        }
        return {};
      },
      storage: {
        from: () => ({
          remove: async (paths: string[]) => {
            removedPaths.push(paths);
            return { error: null };
          },
        }),
      },
    });

    const req = new Request("http://localhost/api/provider/vehicles/v1", { method: "DELETE" });
    const res = await DELETE(req, { params: Promise.resolve({ vehicleId: "v1" }) });
    expect(res.status).toBe(200);
    expect(removedPaths).toEqual([["prov-1/s1/v1/photo.jpg"]]);
  });
});
