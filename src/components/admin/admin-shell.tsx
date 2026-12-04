"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LogoutButton } from "@/components/shared/logout-button";
import { useDisclosure } from "@/hooks/use-disclosure";
import { cn } from "@/lib/cn";

export interface AdminShellProps {
  adminName: string;
  adminEmail: string;
  pendingProvidersCount?: number;
  openComplaintsCount?: number;
  pendingShopsCount?: number;
  children: ReactNode;
}

function getInitials(name: string, email: string): string {
  const cleaned = name.trim();
  if (cleaned) {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return cleaned.slice(0, 2).toUpperCase();
  }
  return email.slice(0, 2).toUpperCase();
}

const BREADCRUMB_MAP: Record<string, { section: string; page: string }> = {
  "/admin": { section: "Operations", page: "Overview" },
  "/admin/providers": { section: "Main", page: "Providers" },
  "/admin/shops": { section: "Main", page: "Rental Shops" },
  "/admin/vehicles": { section: "Marketplace", page: "Vehicles" },
  "/admin/bookings": { section: "Marketplace", page: "Bookings" },
  "/admin/users": { section: "Marketplace", page: "Customers" },
  "/admin/complaints": { section: "Operations", page: "Complaints" },
  "/admin/payments": { section: "Operations", page: "Payments" },
  "/admin/activity": { section: "Operations", page: "Audit Logs" },
  "/admin/settings": { section: "Account", page: "Settings" },
};

/**
 * RentLocal Super Admin Dashboard shell with grouped sidebar, mobile drawer, and compact top bar.
 */
export function AdminShell({
  adminName,
  adminEmail,
  pendingProvidersCount = 0,
  openComplaintsCount = 0,
  pendingShopsCount = 0,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const { isOpen, open, close } = useDisclosure(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const initials = getInitials(adminName, adminEmail);
  const breadcrumb = BREADCRUMB_MAP[pathname] ?? { section: "Operations", page: "Console" };
  const totalAlerts = pendingProvidersCount + pendingShopsCount + openComplaintsCount;

  const navGroups = [
    {
      label: "Main",
      items: [
        { label: "Overview", href: "/admin" },
        {
          label: "Providers",
          href: "/admin/providers",
          badge: pendingProvidersCount > 0 ? pendingProvidersCount : undefined,
          badgeTone: "warning" as const,
        },
        {
          label: "Rental Shops",
          href: "/admin/shops",
          badge: pendingShopsCount > 0 ? pendingShopsCount : undefined,
          badgeTone: "warning" as const,
        },
      ],
    },
    {
      label: "Marketplace",
      items: [
        { label: "Vehicles", href: "/admin/vehicles" },
        { label: "Bookings", href: "/admin/bookings" },
        { label: "Customers", href: "/admin/users" },
      ],
    },
    {
      label: "Operations",
      items: [
        {
          label: "Complaints",
          href: "/admin/complaints",
          badge: openComplaintsCount > 0 ? openComplaintsCount : undefined,
          badgeTone: "danger" as const,
        },
        { label: "Payments", href: "/admin/payments" },
        { label: "Audit Logs", href: "/admin/activity" },
      ],
    },
    {
      label: "Account",
      items: [{ label: "Settings", href: "/admin/settings" }],
    },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* RentLocal Brand & Super Admin Role */}
        <div className="flex h-14 items-center justify-between gap-2 border-b border-border px-3.5">
          <Link
            href="/admin"
            onClick={close}
            className="flex min-w-0 items-center gap-2 rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span
              aria-hidden="true"
              className="h-3 w-3 shrink-0 rounded-[3px] border border-primary bg-accent"
            />
            <span className="truncate text-base font-semibold tracking-tight text-foreground">
              RentLocal
            </span>
          </Link>
          <span className="shrink-0 whitespace-nowrap rounded-[4px] bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground">
            Super Admin
          </span>
        </div>

        {/* Grouped Navigation */}
        <nav aria-label="Super Admin navigation" className="flex flex-col gap-4 p-3">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                {group.label}
              </p>
              <div className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={close}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between rounded-[6px] px-2.5 py-2 text-[13px] font-medium transition-colors duration-[120ms]",
                        isActive
                          ? "bg-accent font-semibold text-on-accent"
                          : "text-muted hover:bg-surface-low hover:text-foreground"
                      )}
                    >
                      <span className="truncate">{item.label}</span>
                      {item.badge !== undefined ? (
                        <span
                          className={cn(
                            "shrink-0 rounded-[4px] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                            item.badgeTone === "danger"
                              ? "bg-danger-container text-on-danger-container"
                              : "bg-warning-container text-on-warning-container"
                          )}
                        >
                          {item.badge}
                        </span>
                      ) : isActive ? (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                        />
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="border-t border-border pt-3">
            <Link
              href="/"
              onClick={close}
              className="block rounded-[6px] px-2.5 py-2 text-xs font-medium text-muted transition-colors hover:bg-surface-low hover:text-foreground"
            >
              Back to Marketplace
            </Link>
          </div>
        </nav>
      </div>

      {/* Compact Admin Identity Footer */}
      <div className="flex items-center justify-between gap-2 border-t border-border p-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-foreground">
              {adminName || "Administrator"}
            </p>
            <p className="truncate text-[11px] text-muted">{adminEmail}</p>
          </div>
        </div>
        <LogoutButton variant="ghost" />
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background lg:flex-row">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-surface lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div aria-hidden="true" onClick={close} className="fixed inset-0 bg-foreground/40" />
          <aside className="relative z-10 flex w-64 flex-col border-r border-border bg-surface shadow-[0_8px_24px_rgba(41,41,40,0.08)]">
            <div className="flex justify-end border-b border-border px-3 py-2 lg:hidden">
              <button
                type="button"
                onClick={close}
                aria-label="Close sidebar"
                className="rounded-[6px] p-1.5 text-muted hover:bg-surface-muted hover:text-foreground"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{sidebarContent}</div>
          </aside>
        </div>
      )}

      {/* Main Operations Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-surface px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={open}
              aria-label="Open menu"
              className="rounded-[6px] border border-border p-1.5 text-foreground hover:bg-surface-muted lg:hidden"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="flex items-center gap-1.5 truncate text-xs font-medium">
              <span className="hidden text-muted sm:inline">RentLocal</span>
              <span className="hidden text-border sm:inline">/</span>
              <span className="hidden text-muted md:inline">{breadcrumb.section}</span>
              <span className="hidden text-border md:inline">/</span>
              <span className="font-semibold text-foreground">{breadcrumb.page}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Operational alerts"
                className="relative inline-flex items-center gap-1.5 rounded-[6px] border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary"
              >
                <span>Alerts</span>
                {totalAlerts > 0 && (
                  <span className="rounded-[4px] bg-accent px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-on-accent">
                    {totalAlerts}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 z-30 mt-2 w-72 rounded-lg border border-border bg-surface shadow-[0_8px_24px_rgba(41,41,40,0.08)]">
                  <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                    <span className="text-xs font-semibold text-foreground">Operational queue</span>
                    <span className="text-[11px] font-medium tabular-nums text-muted">
                      {totalAlerts} pending
                    </span>
                  </div>
                  <ul className="divide-y divide-border text-xs">
                    <li className="p-3 hover:bg-surface-low">
                      <Link
                        href="/admin/providers"
                        onClick={() => setNotifOpen(false)}
                        className="flex items-center justify-between"
                      >
                        <span className="font-medium text-foreground">Provider applications</span>
                        <span className="tabular-nums text-muted">{pendingProvidersCount}</span>
                      </Link>
                    </li>
                    <li className="p-3 hover:bg-surface-low">
                      <Link
                        href="/admin/shops"
                        onClick={() => setNotifOpen(false)}
                        className="flex items-center justify-between"
                      >
                        <span className="font-medium text-foreground">Shop verifications</span>
                        <span className="tabular-nums text-muted">{pendingShopsCount}</span>
                      </Link>
                    </li>
                    <li className="p-3 hover:bg-surface-low">
                      <Link
                        href="/admin/complaints"
                        onClick={() => setNotifOpen(false)}
                        className="flex items-center justify-between"
                      >
                        <span className="font-medium text-foreground">Open complaints</span>
                        <span className="tabular-nums text-muted">{openComplaintsCount}</span>
                      </Link>
                    </li>
                  </ul>
                </div>
              )}
            </div>

            <div
              title={`${adminName || "Admin"} (${adminEmail})`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
            >
              {initials}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
