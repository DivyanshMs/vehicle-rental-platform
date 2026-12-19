"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { useDisclosure } from "@/hooks/use-disclosure";
import { cn } from "@/lib/cn";
import type { NavItem } from "@/types/domain";

export interface TopNavbarProps {
  navItems: NavItem[];
  subtitle?: string;
  rightSlot?: ReactNode;
}

/**
 * Flat 64px top navigation bar with 3-column centered logo grid and mobile menu drawer.
 */
export function TopNavbar({ navItems, subtitle, rightSlot }: TopNavbarProps) {
  const pathname = usePathname();
  const { isOpen, toggle, close } = useDisclosure(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface">
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-3 items-center px-4 sm:px-6 lg:px-8">
        {/* Left Column: Primary Navigation Links */}
        <div className="flex items-center justify-start">
          <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "inline-flex h-16 items-center gap-1.5 whitespace-nowrap border-b-2 text-[13px] font-medium transition-colors duration-[120ms]",
                    isActive
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted hover:text-foreground"
                  )}
                >
                  {isActive && (
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />
                  )}
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Center Column: RENT&GO Logo */}
        <div className="flex items-center justify-center">
          <BrandLogo subtitle={subtitle} />
        </div>

        {/* Right Column: Auth / Portal Actions on Desktop, Menu Trigger on Mobile */}
        <div className="flex items-center justify-end">
          <div className="hidden items-center gap-3 md:flex">{rightSlot}</div>

          <button
            type="button"
            onClick={toggle}
            aria-expanded={isOpen}
            aria-label="Toggle navigation menu"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-[6px] p-2 text-muted transition-colors duration-[120ms] hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
          >
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              {isOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="border-t border-border bg-surface px-4 py-3 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-[6px] px-3 py-2 text-sm font-medium transition-colors duration-[120ms]",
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
          {rightSlot && (
            <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">{rightSlot}</div>
          )}
        </div>
      )}
    </header>
  );
}
