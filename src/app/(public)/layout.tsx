import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { LogoutButton } from "@/components/shared/logout-button";
import { TopNavbar } from "@/components/shared/top-navbar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { publicNavItems } from "@/config/navigation";
import { siteConfig } from "@/config/site";
import { getDefaultPortalForRole, getPortalLabelForRole } from "@/lib/auth/guards";
import { getPageAuthContext } from "@/lib/auth/session";

async function PublicHeader() {
  const ctx = await getPageAuthContext();

  if (!ctx) {
    return (
      <TopNavbar
        navItems={publicNavItems}
        rightSlot={
          <>
            <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Log In
            </Link>
            <Link href="/register" className={buttonVariants({ size: "sm" })}>
              Sign Up
            </Link>
          </>
        }
      />
    );
  }

  const role = ctx.profile.role;
  const hasPendingProviderApp =
    role === "customer" && ctx.provider?.verification_status === "pending";
  const navItems =
    role === "customer" && !hasPendingProviderApp
      ? publicNavItems
      : publicNavItems.filter((item) => item.href !== "/become-a-provider");
  const portalHref = hasPendingProviderApp
    ? "/provider/application"
    : getDefaultPortalForRole(role);
  const portalLabel = hasPendingProviderApp
    ? "Application status"
    : getPortalLabelForRole(role);
  const displayName = ctx.profile.full_name || ctx.email;

  return (
    <TopNavbar
      navItems={navItems}
      rightSlot={
        <>
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="max-w-[140px] truncate font-medium text-foreground">
              {displayName}
            </span>
            <Badge variant={hasPendingProviderApp ? "warning" : "info"}>
              {hasPendingProviderApp
                ? "Pending provider"
                : `${role.charAt(0).toUpperCase()}${role.slice(1)}`}
            </Badge>
          </div>
          <Link href={portalHref} className={buttonVariants({ size: "sm" })}>
            {portalLabel}
          </Link>
          <LogoutButton variant="outline" redirectTo={null} />
        </>
      }
    />
  );
}

function PublicHeaderFallback() {
  return <TopNavbar navItems={publicNavItems} />;
}

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Suspense fallback={<PublicHeaderFallback />}>
        <PublicHeader />
      </Suspense>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border bg-surface py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-muted sm:flex-row sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-3">
            <BrandLogo size="sm" priority={false} />
            <span>© 2026 {siteConfig.name}</span>
          </div>
          <nav aria-label="Legal" className="flex flex-wrap items-center gap-4">
            <Link href="/terms" className="transition-colors hover:text-foreground">
              Terms
            </Link>
            <Link href="/privacy" className="transition-colors hover:text-foreground">
              Privacy Policy
            </Link>
            <Link href="/cancellation-policy" className="transition-colors hover:text-foreground">
              Cancellation &amp; Refunds
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
