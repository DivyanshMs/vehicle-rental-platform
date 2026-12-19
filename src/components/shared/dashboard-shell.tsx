"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { useDisclosure } from "@/hooks/use-disclosure";
import { cn } from "@/lib/cn";
import type { NavItem } from "@/types/domain";

export interface DashboardShellProps {
  portalTitle: string;
  homeHref: string;
  navItems: NavItem[];
  headerSlot?: ReactNode;
  children: ReactNode;
}

/**
 * Responsive sidebar dashboard layout with mobile drawer for Provider and Admin portals.
 */
export function DashboardShell({
  portalTitle,
  homeHref,
  navItems,
  headerSlot,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const { isOpen, open, close } = useDisclosure(false);

  const navContent = (
    <nav aria-label={`${portalTitle} navigation`} className="flex flex-col gap-1 p-3">
      {navItems.map((item) => {
        const isActive = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={close}
            className={cn(
              "inline-flex items-center justify-between rounded-[6px] px-3 py-2 text-[13px] font-medium transition-colors duration-[120ms]",
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted hover:bg-surface-muted hover:text-foreground"
            )}
          >
            <span>{item.label}</span>
            {isActive && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />}
          </Link>
        );
      })}
    </nav>
  );

  const marketplaceLink = (
    <div className="border-t border-border p-3">
      <Link
        href="/"
        onClick={close}
        className="block rounded-[6px] px-3 py-2 text-xs font-medium text-muted transition-colors duration-[120ms] hover:bg-surface-muted hover:text-foreground"
      >
        Back to Marketplace
      </Link>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-background lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-surface lg:flex lg:flex-col">
        <div className="flex h-16 items-center border-b border-border px-4">
          <BrandLogo href={homeHref} subtitle={portalTitle} size="sm" />
        </div>
        <div className="flex-1 overflow-y-auto">{navContent}</div>
        {marketplaceLink}
      </aside>

      {/* Mobile Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div aria-hidden="true" onClick={close} className="fixed inset-0 bg-foreground/40" />
          <aside className="relative z-10 flex w-64 flex-col border-r border-border bg-surface shadow-[0_8px_24px_rgba(41,41,40,0.08)]">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <BrandLogo href={homeHref} subtitle={portalTitle} size="sm" />
              <button
                type="button"
                onClick={close}
                aria-label="Close sidebar"
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-[6px] p-1.5 text-muted hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{navContent}</div>
            {marketplaceLink}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-surface px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={open}
              aria-label="Open sidebar"
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-[6px] p-2 text-muted hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <span className="text-sm font-semibold text-foreground lg:hidden">{portalTitle}</span>
          </div>
          <div className="flex items-center gap-3">{headerSlot}</div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
