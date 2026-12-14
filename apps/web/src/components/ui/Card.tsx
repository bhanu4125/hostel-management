import type { HTMLAttributes, ReactNode } from "react";

/**
 * Flat editorial card: hairline border on the secondary surface, no shadow.
 * Sub-components keep padding/typography consistent across dashboards.
 */
export function Card({ className = "", ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-md border border-hairline bg-surface-secondary/60 ${className}`}
      {...rest}
    />
  );
}

export function CardHeader({ className = "", children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`border-b border-hairline px-5 py-4 ${className}`} {...rest}>
      {children}
    </div>
  );
}

export function CardTitle({ children }: { children: ReactNode }) {
  return <h3 className="font-serif text-lg font-semibold leading-snug text-ink">{children}</h3>;
}

export function CardDescription({ children }: { children: ReactNode }) {
  return <p className="mt-1 text-sm text-ink-muted">{children}</p>;
}

export function CardContent({ className = "", children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`px-5 py-4 ${className}`} {...rest}>
      {children}
    </div>
  );
}
