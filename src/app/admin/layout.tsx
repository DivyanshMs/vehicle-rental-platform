import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export const instant = false;

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const ctx = await requireAdminPage("/admin");
  const adminClient = createSupabaseAdminClient();

  const [
    { count: pendingProvidersCount },
    { count: pendingShopsCount },
    { count: openComplaintsCount },
  ] = await Promise.all([
    adminClient
      .from("providers")
      .select("*", { count: "exact", head: true })
      .eq("verification_status", "pending"),
    adminClient
      .from("rental_shops")
      .select("*", { count: "exact", head: true })
      .eq("verification_status", "pending"),
    adminClient
      .from("complaints")
      .select("*", { count: "exact", head: true })
      .in("status", ["open", "under_review"]),
  ]);

  return (
    <AdminShell
      adminName={ctx.profile.full_name}
      adminEmail={ctx.profile.email}
      pendingProvidersCount={pendingProvidersCount ?? 0}
      pendingShopsCount={pendingShopsCount ?? 0}
      openComplaintsCount={openComplaintsCount ?? 0}
    >
      {children}
    </AdminShell>
  );
}
