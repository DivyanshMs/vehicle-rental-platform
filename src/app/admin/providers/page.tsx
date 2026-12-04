import { ProviderVerificationList } from "@/components/admin/provider-verification-list";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ProviderRow } from "@/types/database";

export const instant = false;

export default async function AdminProvidersPage() {
  await requireAdminPage("/admin/providers");

  const adminClient = createSupabaseAdminClient();
  const { data } = await adminClient
    .from("providers")
    .select("*")
    .order("created_at", { ascending: false })
    .returns<ProviderRow[]>();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.4px] text-foreground sm:text-[32px] sm:leading-[38px]">
          Provider Verification
        </h1>
        <p className="mt-1 text-sm text-muted">
          Review provider applications, inspect private verification documents, and approve or
          reject accounts.
        </p>
      </div>
      <ProviderVerificationList initialProviders={data ?? []} />
    </div>
  );
}
