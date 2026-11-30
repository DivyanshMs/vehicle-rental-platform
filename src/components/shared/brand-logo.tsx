import Link from "next/link";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/cn";

export interface BrandLogoProps {
  href?: string;
  subtitle?: string;
  className?: string;
}

/**
 * Brand wordmark and icon link.
 */
export function BrandLogo({ href = "/", subtitle, className }: BrandLogoProps) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
        R
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-base font-bold tracking-tight text-foreground">{siteConfig.name}</span>
        {subtitle && <span className="text-[11px] font-medium text-muted">{subtitle}</span>}
      </span>
    </Link>
  );
}
