import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireApiAuth = vi.fn();
const mockCreateSupabaseServerClient = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireApiAuth: (...args: unknown[]) => mockRequireApiAuth(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => mockCreateSupabaseServerClient(),
}));

import { POST } from "./route";

describe("POST /api/provider/vehicles/[vehicleId]/blocks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: { userId: "u1", provider: { id: "prov-1", verification_status: "approved" } },
    });
  });

  it("returns 409 Conflict when maintenance block overlaps an active/confirmed/pending booking", async () => {
    mockCreateSupabaseServerClient.mockResolvedValue({
      from: (table: string) => {
        if (table === "vehicles") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { id: "v1", provider_id: "prov-1" } }),
                }),
              }),
            }),
          };
        }
        if (table === "bookings") {
          return {
            select: () => ({
              eq: () => ({
                in: () => ({
                  lt: () => ({
                    gt: async () => ({ count: 1, error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        return {};
      },
    });

    const req = new Request("http://localhost/api/provider/vehicles/v1/blocks", {
      method: "POST",
      body: JSON.stringify({
        start_time: "2027-01-10T10:00:00Z",
        end_time: "2027-01-11T10:00:00Z",
        reason: "Engine service",
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ vehicleId: "v1" }) });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("BOOKING_CONFLICT");
  });

  it("creates maintenance block when no overlapping booking exists", async () => {
    mockCreateSupabaseServerClient.mockResolvedValue({
      from: (table: string) => {
        if (table === "vehicles") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { id: "v1", provider_id: "prov-1" } }),
                }),
              }),
            }),
          };
        }
        if (table === "bookings") {
          return {
            select: () => ({
              eq: () => ({
                in: () => ({
                  lt: () => ({
                    gt: async () => ({ count: 0, error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "vehicle_blocks") {
          return {
            insert: () => ({
              select: () => ({
                single: async () => ({ data: { id: "b1", vehicle_id: "v1" }, error: null }),
              }),
            }),
          };
        }
        return {};
      },
    });

    const req = new Request("http://localhost/api/provider/vehicles/v1/blocks", {
      method: "POST",
      body: JSON.stringify({
        start_time: "2027-01-10T10:00:00Z",
        end_time: "2027-01-11T10:00:00Z",
        reason: "Engine service",
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ vehicleId: "v1" }) });
    expect(res.status).toBe(201);
  });
});
