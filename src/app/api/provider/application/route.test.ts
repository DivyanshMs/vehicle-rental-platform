import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireApiAuth = vi.fn();
const mockCreateSupabaseServerClient = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireApiAuth: (...args: unknown[]) => mockRequireApiAuth(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => mockCreateSupabaseServerClient(),
}));

import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as getApplication, POST as postApplication } from "./route";

describe("Provider Application & Logout APIs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects unauthenticated GET /api/provider/application with 401", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: { code: "UNAUTHORIZED" } }), { status: 401 }),
    });

    const res = await getApplication();
    expect(res.status).toBe(401);
  });

  it("forces pending verification status on POST /api/provider/application", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: {
        userId: "user-1",
        email: "user@example.com",
        profile: { id: "user-1", role: "customer", is_suspended: false },
        provider: null,
      },
    });

    const insertPayloadCapture: unknown[] = [];
    mockCreateSupabaseServerClient.mockResolvedValue({
      from: () => ({
        insert: (payload: unknown) => {
          insertPayloadCapture.push(payload);
          return {
            select: () => ({
              single: async () => ({
                data: { id: "prov-1", ...(payload as object) },
                error: null,
              }),
            }),
          };
        },
      }),
    });

    const req = new Request("http://localhost/api/provider/application", {
      method: "POST",
      body: JSON.stringify({
        business_name: "Metro Rentals",
        business_email: "metro@example.com",
        business_phone: "9876543210",
        verification_status: "approved",
      }),
    });

    const res = await postApplication(req);
    expect(res.status).toBe(201);
    expect(insertPayloadCapture[0]).toMatchObject({
      user_id: "user-1",
      verification_status: "pending",
      is_suspended: false,
    });
  });

  it("blocks modifying an already approved provider application", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: {
        userId: "user-1",
        email: "user@example.com",
        profile: { id: "user-1", role: "provider", is_suspended: false },
        provider: { id: "prov-1", verification_status: "approved", is_suspended: false },
      },
    });

    const req = new Request("http://localhost/api/provider/application", {
      method: "POST",
      body: JSON.stringify({
        business_name: "Updated Name",
        business_email: "metro@example.com",
        business_phone: "9876543210",
      }),
    });

    const res = await postApplication(req);
    expect(res.status).toBe(403);
  });

  it("signs out on POST /api/auth/logout", async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });
    mockCreateSupabaseServerClient.mockResolvedValue({ auth: { signOut } });

    const res = await logoutPost();
    expect(res.status).toBe(200);
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
