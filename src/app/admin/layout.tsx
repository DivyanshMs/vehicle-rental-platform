import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdminPage } from "@/lib/auth/session";

export const instant = false;

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdminPage("/admin");

  return <AdminShell>{children}</AdminShell>;
}
