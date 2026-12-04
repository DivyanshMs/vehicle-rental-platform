import { ShopVerificationList, type AdminShopItem } from "@/components/admin/shop-verification-list";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function AdminShopsPage() {
  await requireAdminPage("/admin/shops");

  const adminClient = createSupabaseAdminClient();
  const { data } = await adminClient
    .from("rental_shops")
    .select("*, providers(business_name, verification_status)")
    .order("created_at", { ascending: false })
    .returns<AdminShopItem[]>();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.4px] text-foreground sm:text-[32px] sm:leading-[38px]">
          Shop Verification
        </h1>
        <p className="mt-1 text-sm text-muted">
          Verify rental shop addresses, coordinates, and delivery settings before public listing.
        </p>
      </div>
      <ShopVerificationList initialShops={data ?? []} />
    </div>
  );
}
