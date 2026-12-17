import type { ReactNode } from "react";

export interface EmptyStateProps {
  title: string;
  description?: string;
  children?: ReactNode;
}

/** Consistent empty-list placeholder with optional guidance/action. */
export function EmptyState({ title, description, children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-sm border border-dashed border-hairline px-4 py-10 text-center">
      <p className="text-sm font-semibold">{title}</p>
      {description ? <p className="max-w-md text-sm text-ink-muted">{description}</p> : null}
      {children}
    </div>
  );
}
