export interface LoadingStateProps {
  /** Announced to assistive tech and shown next to the spinner. */
  label?: string;
}

/** Consistent loading placeholder: spinner + label, announced politely. */
export function LoadingState({ label = "Loading…" }: LoadingStateProps) {
  return (
    <p role="status" className="flex items-center gap-3 text-sm text-ink-muted">
      <span
        aria-hidden="true"
        className="h-4 w-4 shrink-0 rounded-full border-2 border-hairline border-t-accent motion-safe:animate-spin"
      />
      {label}
    </p>
  );
}
