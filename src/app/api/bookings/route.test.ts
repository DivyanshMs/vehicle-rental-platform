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

describe("POST /api/bookings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps PostgreSQL 23P01 exclusion violation to 409 BOOKING_CONFLICT", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: { userId: "cust-1", profile: { id: "cust-1", is_suspended: false } },
    });

    mockCreateSupabaseServerClient.mockResolvedValue({
      rpc: async () => ({
        data: null,
        error: { code: "23P01", message: "Vehicle is already booked during the requested window" },
      }),
    });

    const start = new Date(Date.now() + 86_400_000).toISOString();
    const end = new Date(Date.now() + 2 * 86_400_000).toISOString();

    const req = new Request("http://localhost/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        vehicle_id: "11111111-1111-1111-1111-111111111111",
        start_time: start,
        end_time: end,
        fulfillment_type: "pickup",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("BOOKING_CONFLICT");
  });

  it("creates booking atomically and returns 201", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: { userId: "cust-1", profile: { id: "cust-1", is_suspended: false } },
    });

    mockCreateSupabaseServerClient.mockResolvedValue({
      rpc: async () => ({
        data: { id: "booking-1", booking_reference: "VRP-20261201-ABCDEF12", status: "pending" },
        error: null,
      }),
    });

    const start = new Date(Date.now() + 86_400_000).toISOString();
    const end = new Date(Date.now() + 2 * 86_400_000).toISOString();

    const req = new Request("http://localhost/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        vehicle_id: "11111111-1111-1111-1111-111111111111",
        start_time: start,
        end_time: end,
        fulfillment_type: "delivery",
        delivery_address: "123 Main St, Bengaluru",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
  });
});
