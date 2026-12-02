import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * DELETE /api/provider/vehicles/[vehicleId]/blocks/[blockId]
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ vehicleId: string; blockId: string }> }
) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  const { vehicleId, blockId } = await params;
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase
    .from("vehicle_blocks")
    .delete()
    .eq("id", blockId)
    .eq("vehicle_id", vehicleId)
    .eq("provider_id", auth.ctx.provider!.id);

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
