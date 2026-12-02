import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireApiAuth = vi.fn();
const mockCreateSupabaseServerClient = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireApiAuth: (...args: unknown[]) => mockRequireApiAuth(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => mockCreateSupabaseServerClient(),
}));

import { DELETE } from "./route";

describe("DELETE /api/provider/shops/[shopId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: {
        userId: "u1",
        profile: { role: "provider" },
        provider: { id: "prov-1", verification_status: "approved", is_suspended: false },
      },
    });
  });

  it("blocks cross-provider shop deletion with 404", async () => {
    mockCreateSupabaseServerClient.mockResolvedValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { id: "s2", provider_id: "prov-2" } }),
          }),
        }),
      }),
    });

    const res = await DELETE(new Request("http://localhost/api/provider/shops/s2", { method: "DELETE" }), {
      params: Promise.resolve({ shopId: "s2" }),
    });
    expect(res.status).toBe(404);
  });

  it("blocks deleting a shop when bookings exist (409)", async () => {
    mockCreateSupabaseServerClient.mockResolvedValue({
      from: (table: string) => {
        if (table === "rental_shops") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: "s1", provider_id: "prov-1" } }),
              }),
            }),
          };
        }
        if (table === "bookings") {
          return {
            select: () => ({
              eq: async () => ({ count: 2 }),
            }),
          };
        }
        return {};
      },
    });

    const res = await DELETE(new Request("http://localhost/api/provider/shops/s1", { method: "DELETE" }), {
      params: Promise.resolve({ shopId: "s1" }),
    });
    expect(res.status).toBe(409);
  });

  it("deletes shop and cleans up vehicle-images storage when 0 bookings exist", async () => {
    const removedPaths: string[][] = [];

    mockCreateSupabaseServerClient.mockResolvedValue({
      from: (table: string) => {
        if (table === "rental_shops") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: "s1", provider_id: "prov-1" } }),
              }),
            }),
            delete: () => ({
              eq: async () => ({ error: null }),
            }),
          };
        }
        if (table === "bookings") {
          return {
            select: () => ({
              eq: async () => ({ count: 0 }),
            }),
          };
        }
        if (table === "vehicles") {
          return {
            select: () => ({
              eq: () => ({
                returns: async () => ({ data: [{ id: "v1" }] }),
              }),
            }),
            delete: () => ({
              eq: async () => ({ error: null }),
            }),
          };
        }
        if (table === "vehicle_images") {
          return {
            select: () => ({
              in: () => ({
                returns: async () => ({ data: [{ storage_path: "prov-1/s1/v1/img.png" }] }),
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

    const res = await DELETE(new Request("http://localhost/api/provider/shops/s1", { method: "DELETE" }), {
      params: Promise.resolve({ shopId: "s1" }),
    });
    expect(res.status).toBe(200);
    expect(removedPaths).toEqual([["prov-1/s1/v1/img.png"]]);
  });
});
