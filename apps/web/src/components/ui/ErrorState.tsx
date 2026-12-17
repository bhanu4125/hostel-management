export interface ErrorStateProps {
  message: string;
  /** When provided, renders a Retry button wired to the page's refetch. */
  onRetry?: () => void;
}

/** Consistent error panel: alert semantics, optional one-click retry. */
export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-sm border border-danger/30 bg-danger/10 px-4 py-3"
    >
      <p className="text-sm font-medium text-danger">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-sm border border-hairline bg-surface px-3 py-1 text-sm font-medium hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-accent"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}
