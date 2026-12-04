import { redirect } from "next/navigation";
import { VehicleForm } from "@/components/provider/vehicle-form";
import { requireProviderPage } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { RentalShopRow } from "@/types/database";

export const instant = false;

export default async function NewProviderVehiclePage() {
  const ctx = await requireProviderPage("/provider/vehicles/new");
  if (ctx.provider?.verification_status !== "approved") {
    redirect("/provider/vehicles");
  }

  const supabase = await createSupabaseServerClient();
  const { data: shops } = await supabase
    .from("rental_shops")
    .select("id, name, city, verification_status")
    .eq("provider_id", ctx.provider.id)
    .returns<Array<Pick<RentalShopRow, "id" | "name" | "city" | "verification_status">>>();

  if (!shops || shops.length === 0) {
    redirect("/provider/shops/new");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.3px] text-foreground">
          Add Physical Vehicle
        </h1>
        <p className="mt-1 text-sm text-muted">
          Create an independent inventory record for a single physical vehicle.
        </p>
      </div>
      <VehicleForm mode="create" shops={shops} />
    </div>
  );
}
