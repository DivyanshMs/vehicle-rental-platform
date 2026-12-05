import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";

export type BrandLogoSize = "sm" | "md" | "lg";
export type BrandLogoTheme = "light" | "dark";

export interface BrandLogoProps {
  href?: string;
  subtitle?: string;
  size?: BrandLogoSize;
  theme?: BrandLogoTheme;
  priority?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<BrandLogoSize, string> = {
  sm: "h-5 w-auto max-w-none",
  md: "h-5 w-auto max-w-none sm:h-7 md:h-8",
  lg: "h-7 w-auto max-w-none sm:h-8",
};

/**
 * Single source of truth for the RENT&GO brand mark across navbar, footer, auth, and dashboards.
 */
export function BrandLogo({
  href = "/",
  subtitle,
  size = "md",
  theme = "light",
  priority = true,
  className,
}: BrandLogoProps) {
  return (
    <Link
      href={href}
      aria-label="RENT&GO Home"
      className={cn("inline-flex flex-col items-center justify-center leading-none", className)}
    >
      <Image
        src="/Images/LOGO MAIN.webp"
        alt="RENT&GO"
        width={2400}
        height={337}
        priority={priority}
        unoptimized
        className={cn(
          "object-contain",
          SIZE_CLASSES[size],
          theme === "dark" && "brightness-0 invert"
        )}
      />
      {subtitle && <span className="mt-0.5 text-[10px] font-medium text-muted">{subtitle}</span>}
    </Link>
  );
}
