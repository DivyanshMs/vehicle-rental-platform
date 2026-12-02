import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { VehicleImageRow } from "@/types/database";

/**
 * PATCH /api/provider/vehicles/[vehicleId]/images/[imageId]
 * Marks the image as primary for the vehicle.
 */
export async function PATCH(
  _request: Request,
  { params }: { params: Promise<{ vehicleId: string; imageId: string }> }
) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  const { vehicleId, imageId } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: target } = await supabase
    .from("vehicle_images")
    .select("id")
    .eq("id", imageId)
    .eq("vehicle_id", vehicleId)
    .eq("provider_id", auth.ctx.provider!.id)
    .maybeSingle<{ id: string }>();

  if (!target) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Image not found." } }, { status: 404 });
  }

  await supabase
    .from("vehicle_images")
    .update({ is_primary: false })
    .eq("vehicle_id", vehicleId)
    .eq("provider_id", auth.ctx.provider!.id);

  const { data, error } = await supabase
    .from("vehicle_images")
    .update({ is_primary: true })
    .eq("id", imageId)
    .eq("provider_id", auth.ctx.provider!.id)
    .select("*")
    .single<VehicleImageRow>();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ image: data });
}

/**
 * DELETE /api/provider/vehicles/[vehicleId]/images/[imageId]
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ vehicleId: string; imageId: string }> }
) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  const { vehicleId, imageId } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: image } = await supabase
    .from("vehicle_images")
    .select("id, storage_path")
    .eq("id", imageId)
    .eq("vehicle_id", vehicleId)
    .eq("provider_id", auth.ctx.provider!.id)
    .maybeSingle<Pick<VehicleImageRow, "id" | "storage_path">>();

  if (!image) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Image not found." } }, { status: 404 });
  }

  const { error } = await supabase
    .from("vehicle_images")
    .delete()
    .eq("id", imageId)
    .eq("provider_id", auth.ctx.provider!.id);

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  await supabase.storage.from("vehicle-images").remove([image.storage_path]);

  return NextResponse.json({ ok: true });
}
