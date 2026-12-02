import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { VehicleImageRow, VehicleRow } from "@/types/database";

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * POST /api/provider/vehicles/[vehicleId]/images
 * - action="sign": returns a signed upload URL in `vehicle-images` scoped to `{provider_id}/...`
 * - action="register": persists the uploaded image record in `vehicle_images`
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ vehicleId: string }> }
) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  const { vehicleId } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: vehicle } = await supabase
    .from("vehicles")
    .select("id, shop_id, provider_id")
    .eq("id", vehicleId)
    .eq("provider_id", auth.ctx.provider!.id)
    .maybeSingle<Pick<VehicleRow, "id" | "shop_id" | "provider_id">>();

  if (!vehicle) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Vehicle not found." } }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  if (body.action === "sign") {
    const filename = typeof body.filename === "string" ? body.filename : "";
    const contentType = typeof body.content_type === "string" ? body.content_type : "";
    const fileSize = typeof body.file_size === "number" ? body.file_size : 0;

    if (!filename.trim()) {
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "filename is required." } }, { status: 400 });
    }
    if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
      return NextResponse.json({ error: { code: "INVALID_FILE_TYPE", message: "Only JPEG, PNG, and WebP images are allowed." } }, { status: 400 });
    }
    if (fileSize <= 0 || fileSize > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: { code: "FILE_TOO_LARGE", message: "Image must be under 5 MB." } }, { status: 400 });
    }

    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
    const objectPath = `${vehicle.provider_id}/${vehicle.shop_id}/${vehicle.id}/${crypto.randomUUID()}-${safeName}`;

    const { data, error } = await supabase.storage
      .from("vehicle-images")
      .createSignedUploadUrl(objectPath);

    if (error || !data) {
      return NextResponse.json(
        { error: { code: "STORAGE_ERROR", message: error?.message ?? "Failed to create upload URL." } },
        { status: 500 }
      );
    }

    return NextResponse.json({ path: objectPath, token: data.token, signedUrl: data.signedUrl });
  }

  const storagePath = typeof body.storage_path === "string" ? body.storage_path.trim() : "";
  if (!storagePath || !storagePath.startsWith(`${vehicle.provider_id}/`)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Valid owned storage_path is required." } },
      { status: 400 }
    );
  }

  const { data: publicUrlData } = supabase.storage.from("vehicle-images").getPublicUrl(storagePath);

  const { count: existingCount } = await supabase
    .from("vehicle_images")
    .select("id", { count: "exact", head: true })
    .eq("vehicle_id", vehicle.id);

  const isPrimary = Boolean(body.is_primary) || (existingCount ?? 0) === 0;

  if (isPrimary) {
    await supabase
      .from("vehicle_images")
      .update({ is_primary: false })
      .eq("vehicle_id", vehicle.id)
      .eq("provider_id", vehicle.provider_id);
  }

  const { data: image, error: insertError } = await supabase
    .from("vehicle_images")
    .insert({
      vehicle_id: vehicle.id,
      provider_id: vehicle.provider_id,
      storage_path: storagePath,
      public_url: publicUrlData.publicUrl,
      display_order: existingCount ?? 0,
      is_primary: isPrimary,
    })
    .select("*")
    .single<VehicleImageRow>();

  if (insertError || !image) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: insertError?.message ?? "Failed to register image." } },
      { status: 400 }
    );
  }

  return NextResponse.json({ image }, { status: 201 });
}
