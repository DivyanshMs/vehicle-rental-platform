import type { ProfileRow, ProviderRow } from "@/types/database";

export interface AuthContext {
  userId: string;
  email: string;
  profile: ProfileRow;
  provider: ProviderRow | null;
}

export type AuthCheckResult =
  | { allowed: true }
  | { allowed: false; status: 401 | 403; code: string; message: string };

/**
 * Validates that a redirect path is a safe relative path (prevents open redirects).
 */
export function sanitizeRedirectPath(nextPath: string | null | undefined, fallback = "/"): string {
  if (!nextPath || typeof nextPath !== "string") {
    return fallback;
  }
  if (!nextPath.startsWith("/") || nextPath.startsWith("//") || nextPath.startsWith("/\\")) {
    return fallback;
  }
  return nextPath;
}

/**
 * Pure authorization check for customer dashboard/API access.
 */
export function canAccessCustomerPortal(ctx: AuthContext | null): AuthCheckResult {
  if (!ctx) {
    return { allowed: false, status: 401, code: "UNAUTHORIZED", message: "Authentication required." };
  }
  if (ctx.profile.is_suspended) {
    return { allowed: false, status: 403, code: "ACCOUNT_SUSPENDED", message: "Your account is suspended." };
  }
  return { allowed: true };
}

/**
 * Pure authorization check for provider portal access (application status & onboarding).
 */
export function canAccessProviderPortal(ctx: AuthContext | null): AuthCheckResult {
  if (!ctx) {
    return { allowed: false, status: 401, code: "UNAUTHORIZED", message: "Authentication required." };
  }
  if (ctx.profile.is_suspended) {
    return { allowed: false, status: 403, code: "ACCOUNT_SUSPENDED", message: "Your account is suspended." };
  }
  if (!ctx.provider && ctx.profile.role !== "provider" && ctx.profile.role !== "admin") {
    return {
      allowed: false,
      status: 403,
      code: "PROVIDER_REQUIRED",
      message: "A provider account or application is required.",
    };
  }
  if (ctx.provider?.is_suspended) {
    return {
      allowed: false,
      status: 403,
      code: "PROVIDER_SUSPENDED",
      message: "Your provider account is suspended.",
    };
  }
  return { allowed: true };
}

/**
 * Pure authorization check for operational provider actions (shops, vehicles, bookings).
 * Requires an approved, non-suspended provider.
 */
export function canManageProviderOperations(ctx: AuthContext | null): AuthCheckResult {
  const portalCheck = canAccessProviderPortal(ctx);
  if (!portalCheck.allowed) {
    return portalCheck;
  }
  if (!ctx?.provider || ctx.provider.verification_status !== "approved") {
    return {
      allowed: false,
      status: 403,
      code: "PROVIDER_NOT_APPROVED",
      message: "Your provider application must be approved before managing shops or vehicles.",
    };
  }
  return { allowed: true };
}

/**
 * Pure authorization check for administrator console/API access.
 */
export function canAccessAdminPortal(ctx: AuthContext | null): AuthCheckResult {
  if (!ctx) {
    return { allowed: false, status: 401, code: "UNAUTHORIZED", message: "Authentication required." };
  }
  if (ctx.profile.is_suspended) {
    return { allowed: false, status: 403, code: "ACCOUNT_SUSPENDED", message: "Your account is suspended." };
  }
  if (ctx.profile.role !== "admin") {
    return {
      allowed: false,
      status: 403,
      code: "ADMIN_REQUIRED",
      message: "Administrator privileges required.",
    };
  }
  return { allowed: true };
}
