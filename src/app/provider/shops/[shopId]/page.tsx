import Link from "next/link";
import { notFound } from "next/navigation";
import { ShopForm } from "@/components/provider/shop-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireProviderPage } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { RentalShopRow } from "@/types/database";

export const instant = false;

const statusVariantMap = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  suspended: "danger",
} as const;

export default async function EditProviderShopPage({
  params,
}: {
  params: Promise<{ shopId: string }>;
}) {
  const ctx = await requireProviderPage("/provider/shops");
  const { shopId } = await params;

  if (!ctx.provider) {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const { data: shop } = await supabase
    .from("rental_shops")
    .select("*")
    .eq("id", shopId)
    .eq("provider_id", ctx.provider.id)
    .maybeSingle<RentalShopRow>();

  if (!shop) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{shop.name}</h1>
            <Badge variant={statusVariantMap[shop.verification_status]}>
              {shop.verification_status.toUpperCase()}
            </Badge>
          </div>
          <p className="text-sm text-muted">
            {shop.city}, {shop.state}
          </p>
        </div>
        <Link href="/provider/shops">
          <Button variant="outline" size="sm">
            Back to Shops
          </Button>
        </Link>
      </div>

      <ShopForm mode="edit" initialShop={shop} />
    </div>
  );
}
