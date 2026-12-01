import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ProviderRow } from "@/types/database";

interface ProviderApplicationPayload {
  business_name?: unknown;
  business_email?: unknown;
  business_phone?: unknown;
  registration_number?: unknown;
  tax_id?: unknown;
  document_paths?: unknown;
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * GET /api/provider/application
 * Returns the authenticated user's provider application, if any.
 */
export async function GET() {
  const auth = await requireApiAuth("customer");
  if (!auth.ok) return auth.response;

  return NextResponse.json({ provider: auth.ctx.provider });
}

/**
 * POST /api/provider/application
 * Submits or resubmits a provider application with `pending` verification status.
 * Never auto-approves a provider.
 */
export async function POST(request: Request) {
  const auth = await requireApiAuth("customer");
  if (!auth.ok) return auth.response;

  let body: ProviderApplicationPayload;
  try {
    body = (await request.json()) as ProviderApplicationPayload;
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const businessName = asNonEmptyString(body.business_name);
  const businessEmail = asNonEmptyString(body.business_email);
  const businessPhone = asNonEmptyString(body.business_phone);
  const registrationNumber = asOptionalString(body.registration_number);
  const taxId = asOptionalString(body.tax_id);

  if (!businessName || !businessEmail || !businessPhone) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "business_name, business_email, and business_phone are required.",
        },
      },
      { status: 400 }
    );
  }

  const documentPaths = Array.isArray(body.document_paths)
    ? body.document_paths.filter(
        (p): p is string => typeof p === "string" && p.startsWith(`${auth.ctx.userId}/`)
      )
    : [];

  const existing = auth.ctx.provider;
  const supabase = await createSupabaseServerClient();

  if (existing) {
    if (existing.verification_status === "approved" || existing.verification_status === "suspended") {
      return NextResponse.json(
        {
          error: {
            code: "APPLICATION_LOCKED",
            message: `Cannot modify provider application in '${existing.verification_status}' status.`,
          },
        },
        { status: 403 }
      );
    }

    const { data, error } = await supabase
      .from("providers")
      .update({
        business_name: businessName,
        business_email: businessEmail,
        business_phone: businessPhone,
        registration_number: registrationNumber,
        tax_id: taxId,
        document_paths: documentPaths,
        verification_status: "pending",
        rejection_reason: null,
      })
      .eq("id", existing.id)
      .eq("user_id", auth.ctx.userId)
      .select("*")
      .single<ProviderRow>();

    if (error) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: error.message } },
        { status: 400 }
      );
    }

    return NextResponse.json({ provider: data });
  }

  const { data, error } = await supabase
    .from("providers")
    .insert({
      user_id: auth.ctx.userId,
      business_name: businessName,
      business_email: businessEmail,
      business_phone: businessPhone,
      registration_number: registrationNumber,
      tax_id: taxId,
      document_paths: documentPaths,
      verification_status: "pending",
      is_suspended: false,
    })
    .select("*")
    .single<ProviderRow>();

  if (error) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: error.message } },
      { status: 400 }
    );
  }

  return NextResponse.json({ provider: data }, { status: 201 });
}
