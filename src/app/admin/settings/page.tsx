import { PlatformSettingsForm } from "@/components/admin/platform-settings-form";
import { EmptyState } from "@/components/shared/empty-state";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { PlatformSettingsRow } from "@/types/database";

export const instant = false;

export default async function AdminSettingsPage() {
  await requireAdminPage("/admin/settings");
  const adminClient = createSupabaseAdminClient();

  const { data: settings } = await adminClient
    .from("platform_settings")
    .select("*")
    .eq("id", "00000000-0000-0000-0000-000000000001")
    .maybeSingle<PlatformSettingsRow>();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[32px] sm:leading-[38px]">
          Platform Settings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Configure marketplace defaults for search radius, online booking holds, and cancellation policy.
        </p>
      </div>

      {settings ? (
        <PlatformSettingsForm initialSettings={settings} />
      ) : (
        <EmptyState
          title="Settings unavailable"
          description="Platform settings record has not been initialized."
        />
      )}
    </div>
  );
}
