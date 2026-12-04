import { UserManagementList } from "@/components/admin/user-management-list";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ProfileRow } from "@/types/database";

export const instant = false;

export default async function AdminUsersPage() {
  await requireAdminPage("/admin/users");
  const adminClient = createSupabaseAdminClient();

  const { data: users } = await adminClient
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false })
    .returns<ProfileRow[]>();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[32px] sm:leading-[38px]">
          Users &amp; Customers
        </h1>
        <p className="mt-1 text-sm text-muted">
          Review customer, provider, and administrator accounts and manage account suspensions.
        </p>
      </div>
      <UserManagementList initialUsers={users ?? []} />
    </div>
  );
}
