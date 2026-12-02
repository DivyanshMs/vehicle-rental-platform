import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type BadgeVariant = "default" | "success" | "warning" | "danger" | "info" | "accent";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantClasses: Record<BadgeVariant, string> = {
  default: "bg-surface-muted text-foreground border-border",
  success: "bg-success-container text-on-success-container border-success/20",
  warning: "bg-warning-container text-on-warning-container border-warning/20",
  danger: "bg-danger-container text-on-danger-container border-danger/20",
  info: "bg-surface-low text-foreground border-border",
  accent: "bg-accent text-on-accent border-accent",
};

/**
 * Compact 4px-radius status tag for verification, booking, payment, and role states.
 */
export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-xs font-medium",
        variantClasses[variant],
        className
      )}
      {...props}
    />
  );
}
