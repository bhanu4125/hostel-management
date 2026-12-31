import type { ReactNode } from "react";

export interface EmptyStateProps {
  title: string;
  description?: string;
  /** Optional leading icon (lucide icon element) for warmth. */
  icon?: ReactNode;
  children?: ReactNode;
}

/** Consistent empty-list placeholder with optional guidance/action. */
export function EmptyState({ title, description, icon, children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-hairline bg-surface-secondary/50 px-4 py-12 text-center">
      {icon ? (
        <span aria-hidden="true" className="mb-1 text-ink-muted/70">
          {icon}
        </span>
      ) : null}
      <p className="font-serif text-base font-semibold text-ink">{title}</p>
      {description ? <p className="max-w-md text-sm text-ink-muted">{description}</p> : null}
      {children}
    </div>
  );
}
