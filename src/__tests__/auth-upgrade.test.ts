import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sanitizeRedirectPath } from "@/lib/auth/guards";

const mockExchangeCodeForSession = vi.fn();
const mockProfilesSelect = vi.fn();
const mockProfilesUpdate = vi.fn();
const mockProvidersSelect = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      exchangeCodeForSession: (...args: unknown[]) => mockExchangeCodeForSession(...args),
    },
    from: (table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () => mockProfilesSelect(),
            }),
          }),
          update: (payload: unknown) => ({
            eq: () => mockProfilesUpdate(payload),
          }),
        };
      }
      if (table === "providers") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () => mockProvidersSelect(),
            }),
          }),
        };
      }
      return {};
    },
  }),
}));

import { GET as authCallbackGet } from "@/app/auth/callback/route";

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
        return [
          line.slice(0, idx).trim(),
          line.slice(idx + 1).trim().replace(/^"|"$/g, ""),
        ];
      })
  );
}

const localEnv = loadEnvLocal();
for (const [k, v] of Object.entries(localEnv)) {
  if (!process.env[k] && v) {
    process.env[k] = v;
  }
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasLiveSupabase = Boolean(SUPABASE_URL && ANON_KEY && SERVICE_ROLE_KEY);

describe("Pre-Deployment Auth Upgrade: OAuth Callback & Open Redirect Security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects cancelled Google OAuth (access_denied) to /login?error=oauth_cancelled", async () => {
    const res = await authCallbackGet(
      new Request("http://localhost:3000/auth/callback?error=access_denied")
    );
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login?error=oauth_cancelled");
  });

  it("redirects failed OAuth callback to /login?error=oauth_failed", async () => {
    const res = await authCallbackGet(
      new Request("http://localhost:3000/auth/callback?error=server_error")
    );
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login?error=oauth_failed");
  });

  it("redirects missing code or exchange failure to /login?error=auth_callback_failed", async () => {
    const noCodeRes = await authCallbackGet(new Request("http://localhost:3000/auth/callback"));
    expect(noCodeRes.status).toBe(307);
    expect(noCodeRes.headers.get("location")).toBe(
      "http://localhost:3000/login?error=auth_callback_failed"
    );

    mockExchangeCodeForSession.mockResolvedValue({
      data: { user: null },
      error: { message: "Invalid code" },
    });
    const badCodeRes = await authCallbackGet(
      new Request("http://localhost:3000/auth/callback?code=bad_code")
    );
    expect(badCodeRes.status).toBe(307);
    expect(badCodeRes.headers.get("location")).toBe(
      "http://localhost:3000/login?error=auth_callback_failed"
    );
  });

  it("prevents open redirects and preserves existing admin/provider roles without overwriting", async () => {
    expect(sanitizeRedirectPath("https://evil.com/phish", "/dashboard/bookings")).toBe(
      "/dashboard/bookings"
    );
    expect(sanitizeRedirectPath("//evil.com", "/dashboard/bookings")).toBe("/dashboard/bookings");

    mockExchangeCodeForSession.mockResolvedValue({
      data: {
        user: {
          id: "admin-1",
          user_metadata: { name: "Google Admin Name" },
        },
      },
      error: null,
    });
    mockProfilesSelect.mockResolvedValue({
      data: { role: "admin", full_name: "Existing Admin", is_suspended: false },
    });
    mockProvidersSelect.mockResolvedValue({ data: null });

    const res = await authCallbackGet(
      new Request("http://localhost:3000/auth/callback?code=ok_code&next=https://evil.com")
    );
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/admin");
    expect(mockProfilesUpdate).not.toHaveBeenCalled();
  });

  it("populates blank full_name from Google OAuth metadata and redirects recovery callbacks to /reset-password", async () => {
    mockExchangeCodeForSession.mockResolvedValue({
      data: {
        user: {
          id: "cust-1",
          user_metadata: { name: "Alex Google" },
        },
      },
      error: null,
    });
    mockProfilesSelect.mockResolvedValue({
      data: { role: "customer", full_name: "", is_suspended: false },
    });
    mockProvidersSelect.mockResolvedValue({ data: null });

    const custRes = await authCallbackGet(
      new Request("http://localhost:3000/auth/callback?code=ok_code&next=/search")
    );
    expect(custRes.status).toBe(307);
    expect(custRes.headers.get("location")).toBe("http://localhost:3000/search");
    expect(mockProfilesUpdate).toHaveBeenCalledWith({ full_name: "Alex Google" });

    const recoveryRes = await authCallbackGet(
      new Request("http://localhost:3000/auth/callback?code=ok_code&next=/reset-password")
    );
    expect(recoveryRes.status).toBe(307);
    expect(recoveryRes.headers.get("location")).toBe("http://localhost:3000/reset-password");
  });
});

describe.skipIf(!hasLiveSupabase)("Pre-Deployment Auth Upgrade: Live Supabase Auth & Trigger Security", () => {
  let adminClient: SupabaseClient;
  const createdUserIds: string[] = [];

  beforeAll(() => {
    adminClient = createClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  });

  afterAll(async () => {
    for (const uid of createdUserIds) {
      await adminClient.from("profiles").delete().eq("id", uid);
      await adminClient.auth.admin.deleteUser(uid);
    }
  });

  it("ignores client-supplied role metadata, populates OAuth name fallback, and enforces password login/reset", async () => {
    const ts = Date.now();
    const email = `auth.upgrade.${ts}@strada.local`;
    const initialPassword = "VerifyPass123!";
    const updatedPassword = "NewVerifyPass456!";

    // 1. Create user with Google-style `name` and malicious `role: "admin"` metadata
    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password: initialPassword,
      email_confirm: true,
      user_metadata: { name: "OAuth Name Fallback", role: "admin" },
    });
    expect(createErr).toBeNull();
    const userId = created.user!.id;
    createdUserIds.push(userId);

    // Trigger must force role = 'customer' and populate full_name from `name`
    const { data: profile } = await adminClient
      .from("profiles")
      .select("role, full_name")
      .eq("id", userId)
      .single<{ role: string; full_name: string }>();
    expect(profile?.role).toBe("customer");
    expect(profile?.full_name).toBe("OAuth Name Fallback");

    // 2. Wrong password rejected
    const anonClient = createClient(SUPABASE_URL!, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const wrongLogin = await anonClient.auth.signInWithPassword({
      email,
      password: "WrongPassword999!",
    });
    expect(wrongLogin.error).not.toBeNull();

    // 3. Correct login succeeds, then update password and verify login with new password
    const goodLogin = await anonClient.auth.signInWithPassword({
      email,
      password: initialPassword,
    });
    expect(goodLogin.error).toBeNull();
    expect(goodLogin.data.session).not.toBeNull();

    const { error: pwUpdateErr } = await anonClient.auth.updateUser({
      password: updatedPassword,
    });
    expect(pwUpdateErr).toBeNull();

    await anonClient.auth.signOut();

    const newPwLogin = await anonClient.auth.signInWithPassword({
      email,
      password: updatedPassword,
    });
    expect(newPwLogin.error).toBeNull();
    expect(newPwLogin.data.user?.id).toBe(userId);
  }, 20_000);

  it("blocks signInWithPassword for unverified email accounts when email_confirm is false", async () => {
    const ts = Date.now();
    const email = `unverified.${ts}@strada.local`;
    const { data: created } = await adminClient.auth.admin.createUser({
      email,
      password: "VerifyPass123!",
      email_confirm: false,
      user_metadata: { full_name: "Unverified User" },
    });
    createdUserIds.push(created.user!.id);

    const anonClient = createClient(SUPABASE_URL!, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const res = await anonClient.auth.signInWithPassword({
      email,
      password: "VerifyPass123!",
    });
    expect(res.error).not.toBeNull();
    expect(res.error?.message.toLowerCase()).toContain("email not confirmed");
  }, 15_000);
});
