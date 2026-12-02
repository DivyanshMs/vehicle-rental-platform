import { describe, expect, it } from "vitest";
import type { ProfileRow, ProviderRow } from "@/types/database";
import {
  canAccessAdminPortal,
  canAccessCustomerPortal,
  canAccessProviderPortal,
  canManageProviderOperations,
  getDefaultPortalForRole,
  getPortalLabelForRole,
  resolvePostLoginRedirect,
  sanitizeRedirectPath,
  type AuthContext,
} from "./guards";

function makeProfile(overrides: Partial<ProfileRow> = {}): ProfileRow {
  return {
    id: "user-1",
    role: "customer",
    full_name: "Test User",
    email: "user@example.com",
    phone: null,
    is_suspended: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeProvider(overrides: Partial<ProviderRow> = {}): ProviderRow {
  return {
    id: "prov-1",
    user_id: "user-1",
    business_name: "City Rentals",
    business_email: "biz@example.com",
    business_phone: "9999999999",
    registration_number: null,
    tax_id: null,
    document_paths: [],
    verification_status: "pending",
    rejection_reason: null,
    verified_by: null,
    verified_at: null,
    is_suspended: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeCtx(
  profileOverrides: Partial<ProfileRow> = {},
  providerOverrides: Partial<ProviderRow> | null = null
): AuthContext {
  const profile = makeProfile(profileOverrides);
  return {
    userId: profile.id,
    email: profile.email,
    profile,
    provider: providerOverrides ? makeProvider({ user_id: profile.id, ...providerOverrides }) : null,
  };
}

describe("Authorization Guards", () => {
  it("blocks unauthenticated access across all portals with 401", () => {
    expect(canAccessCustomerPortal(null)).toMatchObject({ allowed: false, status: 401 });
    expect(canAccessProviderPortal(null)).toMatchObject({ allowed: false, status: 401 });
    expect(canManageProviderOperations(null)).toMatchObject({ allowed: false, status: 401 });
    expect(canAccessAdminPortal(null)).toMatchObject({ allowed: false, status: 401 });
  });

  it("blocks customer without provider application from provider & admin routes", () => {
    const customerCtx = makeCtx({ role: "customer" }, null);

    expect(canAccessCustomerPortal(customerCtx)).toEqual({ allowed: true });
    expect(canAccessProviderPortal(customerCtx)).toMatchObject({
      allowed: false,
      status: 403,
      code: "PROVIDER_REQUIRED",
    });
    expect(canAccessAdminPortal(customerCtx)).toMatchObject({
      allowed: false,
      status: 403,
      code: "ADMIN_REQUIRED",
    });
  });

  it("allows pending provider into provider portal application view, but blocks operations", () => {
    const pendingProviderCtx = makeCtx({ role: "customer" }, { verification_status: "pending" });

    expect(canAccessProviderPortal(pendingProviderCtx)).toEqual({ allowed: true });
    expect(canManageProviderOperations(pendingProviderCtx)).toMatchObject({
      allowed: false,
      status: 403,
      code: "PROVIDER_NOT_APPROVED",
    });
    expect(canAccessAdminPortal(pendingProviderCtx)).toMatchObject({
      allowed: false,
      status: 403,
      code: "ADMIN_REQUIRED",
    });
  });

  it("allows approved non-suspended provider to manage operations", () => {
    const approvedProviderCtx = makeCtx({ role: "provider" }, { verification_status: "approved" });

    expect(canManageProviderOperations(approvedProviderCtx)).toEqual({ allowed: true });
  });

  it("blocks suspended users and suspended providers", () => {
    const suspendedUser = makeCtx({ is_suspended: true }, { verification_status: "approved" });
    expect(canAccessCustomerPortal(suspendedUser)).toMatchObject({
      allowed: false,
      status: 403,
      code: "ACCOUNT_SUSPENDED",
    });
    expect(canAccessProviderPortal(suspendedUser)).toMatchObject({
      allowed: false,
      status: 403,
      code: "ACCOUNT_SUSPENDED",
    });

    const suspendedProvider = makeCtx(
      { role: "provider" },
      { verification_status: "approved", is_suspended: true }
    );
    expect(canAccessProviderPortal(suspendedProvider)).toMatchObject({
      allowed: false,
      status: 403,
      code: "PROVIDER_SUSPENDED",
    });
  });

  it("allows active admin into admin portal only when role is admin and not suspended", () => {
    const adminCtx = makeCtx({ role: "admin" });
    expect(canAccessAdminPortal(adminCtx)).toEqual({ allowed: true });

    const suspendedAdmin = makeCtx({ role: "admin", is_suspended: true });
    expect(canAccessAdminPortal(suspendedAdmin)).toMatchObject({
      allowed: false,
      status: 403,
      code: "ACCOUNT_SUSPENDED",
    });
  });

  it("sanitizes redirect paths to prevent open redirects", () => {
    expect(sanitizeRedirectPath("/dashboard/bookings")).toBe("/dashboard/bookings");
    expect(sanitizeRedirectPath("//evil.com")).toBe("/");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/");
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/");
    expect(sanitizeRedirectPath(null, "/login")).toBe("/login");
  });

  it("maps roles to default portals and resolves safe post-login redirects", () => {
    expect(getDefaultPortalForRole("admin")).toBe("/admin");
    expect(getDefaultPortalForRole("provider")).toBe("/provider");
    expect(getDefaultPortalForRole("customer")).toBe("/dashboard/bookings");

    expect(getPortalLabelForRole("admin")).toBe("Admin Console");
    expect(getPortalLabelForRole("provider")).toBe("Provider Portal");
    expect(getPortalLabelForRole("customer")).toBe("My Bookings");

    // No next param -> role default portal
    expect(resolvePostLoginRedirect("admin", null)).toBe("/admin");
    expect(resolvePostLoginRedirect("provider", null)).toBe("/provider");
    expect(resolvePostLoginRedirect("customer", null)).toBe("/dashboard/bookings");

    // Cross-role next param -> fallback to own portal
    expect(resolvePostLoginRedirect("customer", "/admin")).toBe("/dashboard/bookings");
    expect(resolvePostLoginRedirect("customer", "/provider/shops")).toBe("/dashboard/bookings");
    expect(resolvePostLoginRedirect("provider", "/admin")).toBe("/provider");

    // Permitted next param -> honored
    expect(resolvePostLoginRedirect("admin", "/admin/providers")).toBe("/admin/providers");
    expect(resolvePostLoginRedirect("provider", "/provider/vehicles")).toBe("/provider/vehicles");
    expect(resolvePostLoginRedirect("customer", "/vehicles/123")).toBe("/vehicles/123");

    // Unsafe or auth loop next param -> fallback
    expect(resolvePostLoginRedirect("provider", "//evil.com")).toBe("/provider");
    expect(resolvePostLoginRedirect("admin", "/login")).toBe("/admin");
  });
});
