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
              "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted hover:bg-surface-muted hover:text-foreground"
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-surface lg:flex lg:flex-col">
        <div className="flex h-16 items-center border-b border-border px-4">
          <BrandLogo href={homeHref} subtitle={portalTitle} />
        </div>
        <div className="flex-1 overflow-y-auto">{navContent}</div>
        <div className="border-t border-border p-3">
          <Link
            href="/"
            className="block rounded-lg px-3 py-2 text-xs font-medium text-muted hover:bg-surface-muted hover:text-foreground"
          >
            Back to Marketplace
          </Link>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            aria-hidden="true"
            onClick={close}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
          />
          <aside className="relative z-10 flex w-64 flex-col bg-surface shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <BrandLogo href={homeHref} subtitle={portalTitle} />
              <button
                type="button"
                onClick={close}
                aria-label="Close sidebar"
                className="rounded-lg p-1.5 text-muted hover:bg-surface-muted"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{navContent}</div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-surface px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={open}
              aria-label="Open sidebar"
              className="rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground lg:hidden"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <span className="text-sm font-semibold text-foreground lg:hidden">{portalTitle}</span>
          </div>
          {headerSlot && <div className="flex items-center gap-3">{headerSlot}</div>}
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
