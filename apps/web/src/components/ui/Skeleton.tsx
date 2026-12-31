import type { HTMLAttributes } from "react";

export interface SkeletonProps extends HTMLAttributes<HTMLSpanElement> {
  /** CSS width, e.g. "16rem", "40%". Defaults to full width. */
  width?: string;
  /** CSS height, e.g. "1rem". Defaults to 1rem. */
  height?: string;
}

/** Single shimmering placeholder block (aria-hidden by design). */
export function Skeleton({ width, height = "1rem", className = "", style, ...rest }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={`skeleton-shimmer block rounded-md ${className}`}
      style={{ width: width ?? "100%", height, ...style }}
      {...rest}
    />
  );
}

/** Multi-line paragraph placeholder. */
export function SkeletonText({ lines = 3, className = "" }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={`space-y-2 ${className}`}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} height="0.85rem" width={index === lines - 1 ? "65%" : "100%"} />
      ))}
    </div>
  );
}

/** Card-shaped placeholder for dashboards and detail panels. */
export function SkeletonCard({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-lg border border-hairline bg-surface p-5 ${className}`}
    >
      <Skeleton height="0.75rem" width="40%" />
      <Skeleton className="mt-4" height="2rem" width="70%" />
      <div className="mt-4 space-y-2">
        <Skeleton height="0.75rem" />
        <Skeleton height="0.75rem" width="85%" />
      </div>
    </div>
  );
}

/** Table-shaped placeholder: header row plus N body rows. */
export function SkeletonTable({ rows = 5, className = "" }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={`space-y-3 ${className}`}>
      <Skeleton height="0.75rem" width="35%" />
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} height="2.25rem" />
      ))}
    </div>
  );
}
