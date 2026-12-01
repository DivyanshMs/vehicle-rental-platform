import Link from "next/link";
import type { ReactNode } from "react";
import { TopNavbar } from "@/components/shared/top-navbar";
import { Button } from "@/components/ui/button";
import { publicNavItems } from "@/config/navigation";
import { siteConfig } from "@/config/site";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNavbar
        navItems={publicNavItems}
        rightSlot={
          <>
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Log In
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">Sign Up</Button>
            </Link>
          </>
        }
      />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border bg-surface py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs text-muted sm:flex-row sm:px-6 lg:px-8">
          <span>{siteConfig.name} — Local Vehicle Rental Marketplace</span>
          <span>Default search radius: {siteConfig.defaultRadiusKm} km</span>
        </div>
      </footer>
    </div>
  );
}
