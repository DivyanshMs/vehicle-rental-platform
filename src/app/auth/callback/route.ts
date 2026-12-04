import { NextResponse } from "next/server";
import { resolvePostLoginRedirect, sanitizeRedirectPath } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Handles Supabase Auth OAuth (Google), email verification, and password recovery callbacks.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const oauthError = searchParams.get("error");
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next");
  const safeNext = rawNext ? sanitizeRedirectPath(rawNext, "") : "";

  if (oauthError) {
    const reason = oauthError === "access_denied" ? "oauth_cancelled" : "oauth_failed";
    return NextResponse.redirect(new URL(`/login?error=${reason}`, origin));
  }

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=auth_callback_failed", origin));
  }

  const supabase = await createSupabaseServerClient();
  const { data: exchangeData, error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError || !exchangeData.user) {
    return NextResponse.redirect(new URL("/login?error=auth_callback_failed", origin));
  }

  // Password recovery callbacks should go directly to /reset-password
  if (safeNext === "/reset-password") {
    return NextResponse.redirect(new URL("/reset-password", origin));
  }

  const user = exchangeData.user;
  const [{ data: profile }, { data: provider }] = await Promise.all([
    supabase
      .from("profiles")
      .select("role, full_name, is_suspended")
      .eq("id", user.id)
      .maybeSingle<{ role: string; full_name: string; is_suspended: boolean }>(),
    supabase
      .from("providers")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle<{ id: string }>(),
  ]);

  // Populate full_name from OAuth metadata only if currently blank; never alter role or is_suspended
  const metaName =
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim()) ||
    (typeof user.user_metadata?.name === "string" && user.user_metadata.name.trim()) ||
    "";
  if (profile && !profile.full_name && metaName) {
    await supabase.from("profiles").update({ full_name: metaName }).eq("id", user.id);
  }

  const destination = resolvePostLoginRedirect(
    profile?.role,
    safeNext || null,
    Boolean(provider)
  );

  return NextResponse.redirect(new URL(destination, origin));
}
