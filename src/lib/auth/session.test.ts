import { beforeEach, describe, expect, it, vi } from "vitest";

const callOrder: string[] = [];
const mockConnection = vi.fn(async () => {
  callOrder.push("connection");
});
const mockRedirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

const mockGetUser = vi.fn();
const mockProfileMaybeSingle = vi.fn();
const mockProviderMaybeSingle = vi.fn();

const mockCreateSupabaseServerClient = vi.fn(async () => {
  callOrder.push("createSupabaseServerClient");
  return {
    auth: {
      getUser: async () => {
        callOrder.push("auth.getUser");
        return mockGetUser();
      },
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            if (table === "profiles") return mockProfileMaybeSingle();
            if (table === "providers") return mockProviderMaybeSingle();
            return { data: null, error: null };
          },
        }),
      }),
    }),
  };
});

vi.mock("next/server", async () => {
  const actual = await vi.importActual<typeof import("next/server")>("next/server");
  return {
    ...actual,
    connection: () => mockConnection(),
  };
});

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => mockCreateSupabaseServerClient(),
}));

import {
  requireAdminPage,
  requireApiAuth,
  requireCustomerPage,
  requireProviderPage,
} from "./session";

describe("Server Page & API Auth Guards", () => {
  beforeEach(() => {
    callOrder.length = 0;
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    mockProfileMaybeSingle.mockResolvedValue({ data: null, error: null });
    mockProviderMaybeSingle.mockResolvedValue({ data: null, error: null });
  });

  it("awaits connection() before reading Supabase session in requireProviderPage", async () => {
    await expect(requireProviderPage("/provider/application")).rejects.toThrow(
      "NEXT_REDIRECT:/login?next=%2Fprovider%2Fapplication"
    );
    expect(callOrder).toEqual(["connection", "createSupabaseServerClient", "auth.getUser"]);
  });

  it("awaits connection() before reading Supabase session in requireCustomerPage", async () => {
    await expect(requireCustomerPage("/dashboard/bookings")).rejects.toThrow(
      "NEXT_REDIRECT:/login?next=%2Fdashboard%2Fbookings"
    );
    expect(callOrder).toEqual(["connection", "createSupabaseServerClient", "auth.getUser"]);
  });

  it("awaits connection() before reading Supabase session in requireAdminPage", async () => {
    await expect(requireAdminPage("/admin")).rejects.toThrow("NEXT_REDIRECT:/login?next=%2Fadmin");
    expect(callOrder).toEqual(["connection", "createSupabaseServerClient", "auth.getUser"]);
  });

  it("never redirects an authenticated user to /login when profile lookup errors (e.g. 42501)", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "user@example.com" } },
      error: null,
    });
    mockProfileMaybeSingle.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "permission denied for table profiles" },
    });

    await expect(requireCustomerPage("/dashboard/bookings")).rejects.toThrow(
      "Unable to load user profile (42501): permission denied for table profiles"
    );
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("never redirects an authenticated user to /login when profile row is missing", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "user@example.com" } },
      error: null,
    });
    mockProfileMaybeSingle.mockResolvedValue({ data: null, error: null });

    await expect(requireProviderPage("/provider/application")).rejects.toThrow(
      "Unable to load user profile (PROFILE_MISSING)"
    );
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("returns 500 PROFILE_LOAD_FAILED instead of 401 in requireApiAuth when profile fails", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "user@example.com" } },
      error: null,
    });
    mockProfileMaybeSingle.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "permission denied for table profiles" },
    });

    const result = await requireApiAuth("customer");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(500);
    }
  });

  it("redirects authenticated wrong-role users to their own portal instead of /login", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "cust-1", email: "cust@example.com" } },
      error: null,
    });
    mockProfileMaybeSingle.mockResolvedValue({
      data: { id: "cust-1", role: "customer", is_suspended: false, email: "cust@example.com" },
      error: null,
    });
    mockProviderMaybeSingle.mockResolvedValue({ data: null, error: null });

    await expect(requireProviderPage("/provider")).rejects.toThrow(
      "NEXT_REDIRECT:/dashboard/bookings"
    );
    await expect(requireAdminPage("/admin")).rejects.toThrow(
      "NEXT_REDIRECT:/dashboard/bookings"
    );
  });
});
