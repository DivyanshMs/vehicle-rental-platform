import { useId, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

/**
 * Accessible form input with optional label, helper text, and validation error.
 */
export function Input({ className, label, error, helperText, id, ...props }: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-[13px] font-medium text-foreground">
          {label}
        </label>
      )}
      <input
        id={inputId}
        aria-invalid={Boolean(error)}
        className={cn(
          "h-10 w-full rounded-[6px] border bg-surface px-3 text-sm text-foreground placeholder:text-outline",
          "transition-colors duration-[120ms] ease-out",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
          "disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60",
          error ? "border-danger focus-visible:ring-danger" : "border-border hover:border-outline",
          className
        )}
        {...props}
      />
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : (
        helperText && <p className="text-xs text-muted">{helperText}</p>
      )}
    </div>
  );
}
