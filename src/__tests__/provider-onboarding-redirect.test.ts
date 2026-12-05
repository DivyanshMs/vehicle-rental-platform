import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  canAccessProviderPortal,
  resolvePostLoginRedirect,
  sanitizeRedirectPath,
} from "@/lib/auth/guards";
import { getAuthCallbackUrl } from "@/lib/url";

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

describe("Provider Onboarding Redirect & Open-Redirect Guards", () => {
  it("preserves /become-a-provider in getAuthCallbackUrl and rejects external open redirects", () => {
    const safeUrl = new URL(getAuthCallbackUrl("/become-a-provider"));
    expect(safeUrl.pathname).toBe("/auth/callback");
    expect(safeUrl.searchParams.get("next")).toBe("/become-a-provider");

    const evilUrl = new URL(getAuthCallbackUrl("https://evil.example.com/phish"));
    expect(evilUrl.searchParams.get("next")).toBeNull();

    const protocolRelativeUrl = new URL(getAuthCallbackUrl("//evil.example.com"));
    expect(protocolRelativeUrl.searchParams.get("next")).toBeNull();

    expect(sanitizeRedirectPath("https://evil.com", "/dashboard/bookings")).toBe(
      "/dashboard/bookings"
    );
    expect(sanitizeRedirectPath("//evil.com", "/dashboard/bookings")).toBe(
      "/dashboard/bookings"
    );
    expect(sanitizeRedirectPath("/become-a-provider", "/dashboard/bookings")).toBe(
      "/become-a-provider"
    );
  });

  it("allows customer with no provider row to land on /become-a-provider, while blocking /provider before application", () => {
    expect(resolvePostLoginRedirect("customer", "/become-a-provider", false)).toBe(
      "/become-a-provider"
    );
    // Before a provider record exists, /provider/application falls back to customer dashboard
    expect(resolvePostLoginRedirect("customer", "/provider/application", false)).toBe(
      "/dashboard/bookings"
    );
    // Once provider record exists, /provider/application is permitted
    expect(resolvePostLoginRedirect("customer", "/provider/application", true)).toBe(
      "/provider/application"
    );
  });
});

describe.skipIf(!hasLiveSupabase)(
  "Provider Registration -> Application -> Admin Approval Promotion (Live Supabase)",
  () => {
    let adminClient: SupabaseClient;
    let userClient: SupabaseClient;
    let userId = "";
    let providerId = "";
    const ts = Date.now();
    const email = `prov-onboard-${ts}@example.com`;
    const password = "OnboardPass!234";

    beforeAll(() => {
      adminClient = createClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      userClient = createClient(SUPABASE_URL!, ANON_KEY!, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
    });

    afterAll(async () => {
      if (!adminClient) return;
      if (providerId) {
        await adminClient.from("providers").delete().eq("id", providerId);
      }
      if (userId) {
        await adminClient.auth.admin.deleteUser(userId);
      }
    });

    it("keeps initial role='customer' on signup, submits pending application to admin queue, and promotes role='provider' on admin approval", async () => {
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: "Onboard Owner", role: "provider" },
      });
      expect(createErr).toBeNull();
      userId = created.user!.id;

      // Trigger must keep initial role as 'customer'
      const { data: initialProfile } = await adminClient
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .single();
      expect(initialProfile?.role).toBe("customer");

      // Sign in as user and submit provider application (RLS allows authenticated user to insert own pending application)
      const { error: signInErr } = await userClient.auth.signInWithPassword({ email, password });
      expect(signInErr).toBeNull();

      const { data: provRow, error: insertErr } = await userClient
        .from("providers")
        .insert({
          user_id: userId,
          business_name: `Onboard Fleet ${ts}`,
          business_email: email,
          business_phone: "+91 9876500001",
          verification_status: "pending",
        })
        .select("*")
        .single();
      expect(insertErr).toBeNull();
      expect(provRow?.verification_status).toBe("pending");
      providerId = provRow!.id;

      // Visible in Admin pending queue
      const { data: pendingQueue } = await adminClient
        .from("providers")
        .select("id, verification_status")
        .eq("verification_status", "pending")
        .eq("id", providerId);
      expect(pendingQueue).toHaveLength(1);

      // Admin approval updates providers.verification_status='approved' AND promotes profiles.role='provider'
      const { error: approveErr } = await adminClient
        .from("providers")
        .update({ verification_status: "approved", verified_at: new Date().toISOString() })
        .eq("id", providerId);
      expect(approveErr).toBeNull();

      const { error: promoteErr } = await adminClient
        .from("profiles")
        .update({ role: "provider" })
        .eq("id", userId)
        .eq("role", "customer");
      expect(promoteErr).toBeNull();

      const { data: promotedProfile } = await adminClient
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .single();
      expect(promotedProfile?.role).toBe("provider");

      const { data: approvedProvider } = await adminClient
        .from("providers")
        .select("*")
        .eq("id", providerId)
        .single();

      const access = canAccessProviderPortal({
        userId,
        email,
        profile: promotedProfile!,
        provider: approvedProvider!,
      });
      expect(access).toEqual({ allowed: true });
    }, 25_000);
  }
);
