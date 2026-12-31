import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a label swap + spinner dot and disables interaction. */
  loading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-white hover:bg-accent-strong hover:shadow-md disabled:bg-ink-muted/40 disabled:hover:shadow-none",
  secondary:
    "border border-hairline bg-surface text-ink shadow-xs hover:border-accent/40 hover:bg-surface-secondary disabled:text-ink-muted",
  ghost: "bg-transparent text-ink hover:bg-surface-secondary disabled:text-ink-muted",
  danger:
    "bg-danger text-white hover:opacity-90 hover:shadow-md disabled:bg-ink-muted/40 disabled:hover:shadow-none",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-base",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  type = "button",
  children,
  className = "",
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-md font-medium
        shadow-xs transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2
        focus-visible:outline-accent disabled:cursor-not-allowed active:scale-[0.98]
        ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : null}
      {children}
    </button>
  );
}
