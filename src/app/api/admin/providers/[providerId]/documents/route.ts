import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ProviderRow } from "@/types/database";

/**
 * GET /api/admin/providers/[providerId]/documents
 * Generates short-lived (60s) signed URLs for private provider verification documents.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ providerId: string }> }
) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { providerId } = await params;
  const adminClient = createSupabaseAdminClient();

  const { data: provider, error } = await adminClient
    .from("providers")
    .select("id, document_paths")
    .eq("id", providerId)
    .maybeSingle<Pick<ProviderRow, "id" | "document_paths">>();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }
  if (!provider) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Provider not found." } }, { status: 404 });
  }

  const paths = Array.isArray(provider.document_paths) ? provider.document_paths : [];
  const documents = await Promise.all(
    paths.map(async (path) => {
      const { data: signed } = await adminClient.storage
        .from("provider-documents")
        .createSignedUrl(path, 60);
      return {
        path,
        signedUrl: signed?.signedUrl ?? null,
      };
    })
  );

  return NextResponse.json({ documents });
}
