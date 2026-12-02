import type { ProfileRow, ProviderRow } from "@/types/database";
import type { UserRole } from "@/types/domain";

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
 * Maps a user role to its default authenticated portal path.
 */
export function getDefaultPortalForRole(role: UserRole | string | null | undefined): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "provider":
      return "/provider";
    default:
      return "/dashboard/bookings";
  }
}

/**
 * Returns a human-readable portal CTA label for the user's role.
 */
export function getPortalLabelForRole(role: UserRole | string | null | undefined): string {
  switch (role) {
    case "admin":
      return "Admin Console";
    case "provider":
      return "Provider Portal";
    default:
      return "My Bookings";
  }
}

/**
 * Checks whether a relative path is permitted for the given user role.
 */
export function isPathPermittedForRole(
  path: string,
  role: UserRole | string | null | undefined,
  hasProviderRecord = false
): boolean {
  if (path === "/admin" || path.startsWith("/admin/")) {
    return role === "admin";
  }
  if (path === "/provider" || path.startsWith("/provider/")) {
    return role === "provider" || role === "admin" || hasProviderRecord;
  }
  return true;
}

/**
 * Resolves the safe post-login redirect target for an authenticated user.
 * Honors a safe `next` path only if permitted for the user's role; otherwise falls back to their role portal.
 */
export function resolvePostLoginRedirect(
  role: UserRole | string | null | undefined,
  nextPath: string | null | undefined,
  hasProviderRecord = false
): string {
  const defaultPortal = getDefaultPortalForRole(role);
  const safeNext = sanitizeRedirectPath(nextPath, "");
  if (!safeNext || safeNext === "/login" || safeNext === "/register" || safeNext === "/signup") {
    return defaultPortal;
  }
  if (!isPathPermittedForRole(safeNext, role, hasProviderRecord)) {
    return defaultPortal;
  }
  return safeNext;
}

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
