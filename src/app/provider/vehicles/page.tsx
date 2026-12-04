import Link from "next/link";
import {
  ProviderVehiclesList,
  type ProviderVehicleListItem,
} from "@/components/provider/provider-vehicles-list";
import { Button } from "@/components/ui/button";
import { requireProviderPage } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

export default async function ProviderVehiclesPage() {
  const ctx = await requireProviderPage("/provider/vehicles");
  const provider = ctx.provider;
  const isProviderApproved = provider?.verification_status === "approved" && !provider.is_suspended;

  let vehicles: ProviderVehicleListItem[] = [];
  let shopCount = 0;

  if (provider) {
    const supabase = await createSupabaseServerClient();
    const [{ data: vData }, { count }] = await Promise.all([
      supabase
        .from("vehicles")
        .select("*, rental_shops(id, name, city, verification_status), vehicle_images(*)")
        .eq("provider_id", provider.id)
        .order("created_at", { ascending: false })
        .returns<ProviderVehicleListItem[]>(),
      supabase
        .from("rental_shops")
        .select("id", { count: "exact", head: true })
        .eq("provider_id", provider.id),
    ]);
    vehicles = vData ?? [];
    shopCount = count ?? 0;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.4px] text-foreground sm:text-[32px] sm:leading-[38px]">
            My Vehicles
          </h1>
          <p className="mt-1 text-sm text-muted">
            Manage your rental inventory, pricing, moderation status, and availability across shops.
          </p>
        </div>
        {isProviderApproved && shopCount > 0 && (
          <Link href="/provider/vehicles/new">
            <Button variant="accent">+ Add Vehicle</Button>
          </Link>
        )}
      </div>

      {!isProviderApproved && (
        <div className="rounded-lg border border-warning/30 bg-warning-container p-4 text-xs text-on-warning-container">
          Your provider application must be approved before you can add vehicles.
        </div>
      )}

      {isProviderApproved && shopCount === 0 && (
        <div className="rounded-lg border border-border bg-surface p-4 text-sm text-foreground">
          Create a rental shop first before adding physical vehicles.{" "}
          <Link href="/provider/shops/new" className="font-semibold underline">
            Create Shop →
          </Link>
        </div>
      )}

      <ProviderVehiclesList
        initialVehicles={vehicles}
        canAddVehicle={isProviderApproved && shopCount > 0}
      />
    </div>
  );
}
