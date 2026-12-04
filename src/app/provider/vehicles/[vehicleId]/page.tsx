import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteVehicleButton } from "@/components/provider/delete-vehicle-button";
import { VehicleBlocksManager } from "@/components/provider/vehicle-blocks-manager";
import { VehicleForm } from "@/components/provider/vehicle-form";
import { VehicleImageManager } from "@/components/provider/vehicle-image-manager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireProviderPage } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  RentalShopRow,
  VehicleBlockRow,
  VehicleImageRow,
  VehicleRow,
} from "@/types/database";

export const instant = false;

type VehicleDetailRow = VehicleRow & {
  vehicle_images: VehicleImageRow[];
  vehicle_blocks: VehicleBlockRow[];
};

export default async function EditProviderVehiclePage({
  params,
}: {
  params: Promise<{ vehicleId: string }>;
}) {
  const ctx = await requireProviderPage("/provider/vehicles");
  const { vehicleId } = await params;

  if (!ctx.provider) {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const [{ data: vehicle }, { data: shops }] = await Promise.all([
    supabase
      .from("vehicles")
      .select("*, vehicle_images(*), vehicle_blocks(*)")
      .eq("id", vehicleId)
      .eq("provider_id", ctx.provider.id)
      .maybeSingle<VehicleDetailRow>(),
    supabase
      .from("rental_shops")
      .select("id, name, city, verification_status")
      .eq("provider_id", ctx.provider.id)
      .returns<Array<Pick<RentalShopRow, "id" | "name" | "city" | "verification_status">>>(),
  ]);

  if (!vehicle) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-[-0.3px] text-foreground">
              {vehicle.title}
            </h1>
            <Badge variant={vehicle.is_active ? "success" : "default"}>
              {vehicle.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs tabular-nums text-muted">Unit: {vehicle.unit_identifier}</p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/provider/vehicles">
            <Button variant="outline" size="sm">
              Back to Inventory
            </Button>
          </Link>
          <DeleteVehicleButton vehicleId={vehicle.id} />
        </div>
      </div>

      <VehicleImageManager vehicleId={vehicle.id} initialImages={vehicle.vehicle_images ?? []} />
      <VehicleBlocksManager vehicleId={vehicle.id} initialBlocks={vehicle.vehicle_blocks ?? []} />
      <VehicleForm mode="edit" shops={shops ?? []} initialVehicle={vehicle} />
    </div>
  );
}
