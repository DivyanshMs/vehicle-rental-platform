import type { ReactNode } from "react";
import { DashboardShell } from "@/components/shared/dashboard-shell";
import { LogoutButton } from "@/components/shared/logout-button";
import { Badge } from "@/components/ui/badge";
import { adminNavItems } from "@/config/navigation";

/**
 * Administrator portal layout shell with dedicated navigation and role badge.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <DashboardShell
      portalTitle="Admin Console"
      homeHref="/admin"
      navItems={adminNavItems}
      headerSlot={
        <>
          <Badge variant="warning">Administrator</Badge>
          <LogoutButton variant="outline" />
        </>
      }
    >
      {children}
    </DashboardShell>
  );
}
