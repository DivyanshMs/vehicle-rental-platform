import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRpc = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  }),
}));

import { GET } from "./route";

function setupDbMocks({
  vehicles = [
    {
      id: "v1",
      shop_id: "s1",
      title: "2024 Swift",
      category: "car",
      daily_rate: 1500,
      currency: "INR",
      vehicle_images: [],
    },
  ],
  conflictingBookings = [] as Array<{ vehicle_id: string }>,
  conflictingBlocks = [] as Array<{ vehicle_id: string }>,
} = {}) {
  mockFrom.mockImplementation((table: string) => {
    if (table === "vehicles") {
      return {
        select: () => ({
          in: () => ({
            eq: () => ({
              eq: () => ({
                returns: async () => ({ data: vehicles, error: null }),
              }),
            }),
          }),
        }),
      };
    }
    if (table === "bookings") {
      return {
        select: () => ({
          in: () => ({
            in: () => ({
              lt: () => ({
                gt: async () => ({ data: conflictingBookings, error: null }),
              }),
            }),
          }),
        }),
      };
    }
    if (table === "vehicle_blocks") {
      return {
        select: () => ({
          in: () => ({
            lt: () => ({
              gt: async () => ({ data: conflictingBlocks, error: null }),
            }),
          }),
        }),
      };
    }
    return {};
  });
}

describe("GET /api/shops/search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 on invalid coordinates", async () => {
    const req = new Request("http://localhost/api/shops/search?lat=999&lng=77");
    const res = await GET(req);
    expect(res.status).toBe(400);
  });

  it("returns PostGIS-sorted shops with distance_km and available vehicles", async () => {
    mockRpc.mockResolvedValue({
      data: [
        {
          shop_id: "s1",
          shop_name: "Near Shop",
          city: "Bengaluru",
          latitude: 12.97,
          longitude: 77.59,
          delivery_enabled: true,
          delivery_fee: 50,
          distance_meters: 2340,
          available_vehicle_count: 1,
        },
      ],
      error: null,
    });
    setupDbMocks();

    const req = new Request("http://localhost/api/shops/search?lat=12.9716&lng=77.5946");
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.radius_km).toBe(10);
    expect(body.shops[0].distance_km).toBe(2.34);
    expect(body.shops[0].vehicles).toHaveLength(1);
  });

  it("excludes vehicles currently in an ACTIVE booking even when dates are omitted", async () => {
    mockRpc.mockResolvedValue({
      data: [
        {
          shop_id: "s1",
          shop_name: "Near Shop",
          city: "Bengaluru",
          latitude: 12.97,
          longitude: 77.59,
          delivery_enabled: false,
          delivery_fee: 0,
          distance_meters: 1000,
          available_vehicle_count: 1,
        },
      ],
      error: null,
    });
    setupDbMocks({ conflictingBookings: [{ vehicle_id: "v1" }] });

    const req = new Request("http://localhost/api/shops/search?lat=12.9716&lng=77.5946");
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.shops).toEqual([]);
  });
});
