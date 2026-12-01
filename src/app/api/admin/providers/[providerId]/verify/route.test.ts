import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireApiAuth = vi.fn();
const mockCreateSupabaseAdminClient = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireApiAuth: (...args: unknown[]) => mockRequireApiAuth(...args),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => mockCreateSupabaseAdminClient(),
}));

import { POST } from "./route";

describe("POST /api/admin/providers/[providerId]/verify", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks non-admin callers with 403", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: { code: "ADMIN_REQUIRED" } }), { status: 403 }),
    });

    const req = new Request("http://localhost/api/admin/providers/p1/verify", {
      method: "POST",
      body: JSON.stringify({ action: "approve" }),
    });

    const res = await POST(req, { params: Promise.resolve({ providerId: "p1" }) });
    expect(res.status).toBe(403);
  });

  it("requires rejection_reason when rejecting a provider", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: { userId: "admin-1" },
    });

    const req = new Request("http://localhost/api/admin/providers/p1/verify", {
      method: "POST",
      body: JSON.stringify({ action: "reject" }),
    });

    const res = await POST(req, { params: Promise.resolve({ providerId: "p1" }) });
    expect(res.status).toBe(400);
  });

  it("approves provider, promotes customer role, and logs audit entry", async () => {
    mockRequireApiAuth.mockResolvedValue({
      ok: true,
      ctx: { userId: "admin-1" },
    });

    const auditInserts: unknown[] = [];
    const profileUpdates: unknown[] = [];

    mockCreateSupabaseAdminClient.mockReturnValue({
      from: (table: string) => {
        if (table === "providers") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: "p1", user_id: "u1", verification_status: "pending" },
                  error: null,
                }),
              }),
            }),
            update: (payload: unknown) => ({
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: { id: "p1", user_id: "u1", ...(payload as object) },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "profiles") {
          return {
            update: (payload: unknown) => {
              profileUpdates.push(payload);
              return { eq: () => ({ eq: async () => ({ error: null }) }) };
            },
          };
        }
        if (table === "audit_logs") {
          return {
            insert: async (payload: unknown) => {
              auditInserts.push(payload);
              return { error: null };
            },
          };
        }
        return {};
      },
    });

    const req = new Request("http://localhost/api/admin/providers/p1/verify", {
      method: "POST",
      body: JSON.stringify({ action: "approve" }),
    });

    const res = await POST(req, { params: Promise.resolve({ providerId: "p1" }) });
    expect(res.status).toBe(200);
    expect(profileUpdates).toEqual([{ role: "provider" }]);
    expect(auditInserts[0]).toMatchObject({
      actor_id: "admin-1",
      action: "provider.approve",
      entity_type: "provider",
      entity_id: "p1",
    });
  });
});
