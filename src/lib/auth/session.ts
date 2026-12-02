import { redirect } from "next/navigation";
import { connection, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ProfileRow, ProviderRow } from "@/types/database";
import {
  canAccessAdminPortal,
  canAccessCustomerPortal,
  canAccessProviderPortal,
  canManageProviderOperations,
  getDefaultPortalForRole,
  type AuthCheckResult,
  type AuthContext,
} from "./guards";

export type AuthResolution =
  | { status: "unauthenticated" }
  | { status: "profile_error"; userId: string; code: string; message: string }
  | { status: "authenticated"; ctx: AuthContext };

function logAuthDiagnostic(event: string, fields: Record<string, unknown>) {
  console.info(JSON.stringify({ scope: "auth", event, ...fields }));
}

/**
 * Resolves the current Supabase Auth user, their `profiles` row, and optional
 * `providers` row without collapsing database/profile errors into `unauthenticated`.
 */
export async function resolveAuthState(): Promise<AuthResolution> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    logAuthDiagnostic("session_check", {
      auth_user_present: false,
      auth_error_code: authError?.code ?? null,
    });
    return { status: "unauthenticated" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle<ProfileRow>();

  if (profileError || !profile) {
    const errorCode = profileError?.code ?? "PROFILE_MISSING";
    const errorMessage = profileError?.message ?? "Profile record not found for authenticated user.";

    logAuthDiagnostic("profile_lookup_failed", {
      auth_user_present: true,
      user_id: user.id,
      profile_found: false,
      profile_error_code: errorCode,
    });

    return {
      status: "profile_error",
      userId: user.id,
      code: errorCode,
      message: errorMessage,
    };
  }

  const { data: provider } = await supabase
    .from("providers")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle<ProviderRow>();

  logAuthDiagnostic("session_resolved", {
    auth_user_present: true,
    user_id: user.id,
    profile_found: true,
    role: profile.role,
    is_suspended: profile.is_suspended,
    provider_found: Boolean(provider),
    provider_verification_status: provider?.verification_status ?? null,
    provider_is_suspended: provider?.is_suspended ?? null,
  });

  return {
    status: "authenticated",
    ctx: {
      userId: user.id,
      email: user.email ?? profile.email,
      profile,
      provider: provider ?? null,
    },
  };
}

/**
 * Convenience wrapper returning `AuthContext | null`.
 */
export async function getAuthContext(): Promise<AuthContext | null> {
  const state = await resolveAuthState();
  return state.status === "authenticated" ? state.ctx : null;
}

/**
 * Marks Server Component rendering as request-time dynamic before reading Supabase Auth
 * (whose SDK invokes `Date.now()` internally during session inspection).
 */
async function getPageAuthState(): Promise<AuthResolution> {
  await connection();
  return resolveAuthState();
}

/**
 * Request-time dynamic auth lookup for public Server Components (navbar, landing, login/register).
 */
export async function getPageAuthContext(): Promise<AuthContext | null> {
  const state = await getPageAuthState();
  return state.status === "authenticated" ? state.ctx : null;
}

function handlePageAuthFailure(
  check: Extract<AuthCheckResult, { allowed: false }>,
  loginNext: string,
  ctx?: AuthContext | null
): never {
  const isSuspended =
    check.code === "ACCOUNT_SUSPENDED" || check.code === "PROVIDER_SUSPENDED";
  const target =
    check.status === 401
      ? `/login?next=${encodeURIComponent(loginNext)}`
      : isSuspended || !ctx
        ? `/?error=${encodeURIComponent(check.code)}`
        : getDefaultPortalForRole(ctx.profile.role);

  logAuthDiagnostic("page_redirect", {
    auth_redirect_reason: check.code,
    status: check.status,
    target,
  });

  redirect(target);
}

function requireResolvedPageContext(state: AuthResolution, loginNext: string): AuthContext {
  if (state.status === "unauthenticated") {
    handlePageAuthFailure(
      { allowed: false, status: 401, code: "UNAUTHORIZED", message: "Authentication required." },
      loginNext
    );
  }

  if (state.status === "profile_error") {
    throw new Error(
      `Unable to load user profile (${state.code}): ${state.message}`
    );
  }

  return state.ctx;
}

/**
 * Server Component guard for Customer portal pages.
 */
export async function requireCustomerPage(loginNext = "/dashboard/bookings"): Promise<AuthContext> {
  const state = await getPageAuthState();
  const ctx = requireResolvedPageContext(state, loginNext);
  const check = canAccessCustomerPortal(ctx);
  if (!check.allowed) {
    handlePageAuthFailure(check, loginNext, ctx);
  }
  return ctx;
}

/**
 * Server Component guard for Provider portal pages.
 */
export async function requireProviderPage(loginNext = "/provider"): Promise<AuthContext> {
  const state = await getPageAuthState();
  const ctx = requireResolvedPageContext(state, loginNext);
  const check = canAccessProviderPortal(ctx);
  if (!check.allowed) {
    handlePageAuthFailure(check, loginNext, ctx);
  }
  return ctx;
}

/**
 * Server Component guard for Administrator console pages.
 */
export async function requireAdminPage(loginNext = "/admin"): Promise<AuthContext> {
  const state = await getPageAuthState();
  const ctx = requireResolvedPageContext(state, loginNext);
  const check = canAccessAdminPortal(ctx);
  if (!check.allowed) {
    handlePageAuthFailure(check, loginNext, ctx);
  }
  return ctx;
}

function jsonAuthError(check: Extract<AuthCheckResult, { allowed: false }>) {
  return NextResponse.json(
    { error: { code: check.code, message: check.message } },
    { status: check.status }
  );
}

/**
 * Route Handler guard returning 401/403/500 JSON responses when unauthorized or on profile failure.
 */
export async function requireApiAuth(
  policy: "customer" | "provider_portal" | "approved_provider" | "admin" = "customer"
): Promise<{ ok: true; ctx: AuthContext } | { ok: false; response: NextResponse }> {
  const state = await resolveAuthState();

  if (state.status === "unauthenticated") {
    return {
      ok: false,
      response: jsonAuthError({
        allowed: false,
        status: 401,
        code: "UNAUTHORIZED",
        message: "Authentication required.",
      }),
    };
  }

  if (state.status === "profile_error") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: {
            code: "PROFILE_LOAD_FAILED",
            message: `Unable to load user profile (${state.code}).`,
          },
        },
        { status: 500 }
      ),
    };
  }

  const check =
    policy === "admin"
      ? canAccessAdminPortal(state.ctx)
      : policy === "approved_provider"
        ? canManageProviderOperations(state.ctx)
        : policy === "provider_portal"
          ? canAccessProviderPortal(state.ctx)
          : canAccessCustomerPortal(state.ctx);

  if (!check.allowed) {
    return { ok: false, response: jsonAuthError(check) };
  }

  return { ok: true, ctx: state.ctx };
}
