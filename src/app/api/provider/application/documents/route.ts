import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

/**
 * GET /api/provider/application/documents?path=<objectPath>
 * Generates a short-lived signed download URL for the authenticated user's own document.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth("customer");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const objectPath = searchParams.get("path");

  if (!objectPath || !objectPath.startsWith(`${auth.ctx.userId}/`)) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Access denied for requested document." } },
      { status: 403 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.storage
    .from("provider-documents")
    .createSignedUrl(objectPath, 60);

  if (error || !data) {
    return NextResponse.json(
      { error: { code: "STORAGE_ERROR", message: error?.message ?? "Failed to sign document URL." } },
      { status: 500 }
    );
  }

  return NextResponse.json({ signedUrl: data.signedUrl });
}

/**
 * POST /api/provider/application/documents
 * Creates a signed upload URL in the private `provider-documents` bucket
 * scoped strictly to `{auth.uid()}/...`.
 */
export async function POST(request: Request) {
  const auth = await requireApiAuth("customer");
  if (!auth.ok) return auth.response;

  let body: { filename?: unknown; content_type?: unknown; file_size?: unknown };
  try {
    body = (await request.json()) as {
      filename?: unknown;
      content_type?: unknown;
      file_size?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON body." } },
      { status: 400 }
    );
  }

  if (typeof body.filename !== "string" || body.filename.trim().length === 0) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "filename is required." } },
      { status: 400 }
    );
  }

  if (typeof body.content_type !== "string" || !ALLOWED_MIME_TYPES.has(body.content_type)) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_FILE_TYPE",
          message: "Only PDF, JPEG, and PNG documents are allowed.",
        },
      },
      { status: 400 }
    );
  }

  if (
    typeof body.file_size !== "number" ||
    body.file_size <= 0 ||
    body.file_size > MAX_FILE_SIZE_BYTES
  ) {
    return NextResponse.json(
      { error: { code: "FILE_TOO_LARGE", message: "File size must be between 1 byte and 10 MB." } },
      { status: 400 }
    );
  }

  const safeName = body.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  const objectPath = `${auth.ctx.userId}/${crypto.randomUUID()}-${safeName}`;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.storage
    .from("provider-documents")
    .createSignedUploadUrl(objectPath);

  if (error || !data) {
    return NextResponse.json(
      { error: { code: "STORAGE_ERROR", message: error?.message ?? "Failed to create upload URL." } },
      { status: 500 }
    );
  }

  return NextResponse.json({
    path: objectPath,
    signedUrl: data.signedUrl,
    token: data.token,
  });
}
