import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";

export interface BrandLogoProps {
  href?: string;
  subtitle?: string;
  className?: string;
}

/**
 * Centered RENT&GO brand wordmark link.
 */
export function BrandLogo({ href = "/", subtitle, className }: BrandLogoProps) {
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
        priority
        unoptimized
        className="h-5 w-auto max-w-none sm:h-7 md:h-8"
      />
      {subtitle && <span className="mt-0.5 text-[10px] font-medium text-muted">{subtitle}</span>}
    </Link>
  );
}
