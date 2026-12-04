import {
  VehicleModerationList,
  type AdminVehicleItem,
} from "@/components/admin/vehicle-moderation-list";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function AdminVehiclesPage() {
  await requireAdminPage("/admin/vehicles");
  const adminClient = createSupabaseAdminClient();

  const { data: vehicles } = await adminClient
    .from("vehicles")
    .select("*, rental_shops(id, name, city, providers(id, business_name))")
    .order("created_at", { ascending: false })
    .returns<AdminVehicleItem[]>();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[32px] sm:leading-[38px]">
          Vehicle Moderation
        </h1>
        <p className="mt-1 text-sm text-muted">
          Inspect physical vehicle listings and enforce moderation locks when required.
        </p>
      </div>
      <VehicleModerationList initialVehicles={vehicles ?? []} />
    </div>
  );
}
