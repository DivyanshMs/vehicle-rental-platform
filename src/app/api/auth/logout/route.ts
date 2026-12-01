import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Signs out the current user and clears Supabase Auth session cookies.
 */
export async function POST() {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    return NextResponse.json(
      { error: { code: "LOGOUT_FAILED", message: error.message } },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
