import type { ReactNode } from "react";
import { DashboardShell } from "@/components/shared/dashboard-shell";
import { LogoutButton } from "@/components/shared/logout-button";
import { Badge } from "@/components/ui/badge";
import { providerNavItems } from "@/config/navigation";

/**
 * Provider portal layout shell with dedicated navigation and role badge.
 */
export function ProviderShell({ children }: { children: ReactNode }) {
  return (
    <DashboardShell
      portalTitle="Provider Portal"
      homeHref="/provider"
      navItems={providerNavItems}
      headerSlot={
        <>
          <Badge variant="info">Provider</Badge>
          <LogoutButton variant="outline" />
        </>
      }
    >
      {children}
    </DashboardShell>
  );
}
