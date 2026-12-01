import { redirect } from "next/navigation";
import { ShopForm } from "@/components/provider/shop-form";
import { requireProviderPage } from "@/lib/auth/session";

export const instant = false;

export default async function NewProviderShopPage() {
  const ctx = await requireProviderPage("/provider/shops/new");
  if (ctx.provider?.verification_status !== "approved") {
    redirect("/provider/shops");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Create Rental Shop</h1>
        <p className="text-sm text-muted">
          Add a new physical shop location. Shops require administrator approval before appearing in
          public search.
        </p>
      </div>
      <ShopForm mode="create" />
    </div>
  );
}
