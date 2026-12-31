import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";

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
      className="flex flex-wrap items-center gap-3 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3"
    >
      <TriangleAlert aria-hidden="true" className="h-4 w-4 shrink-0 text-danger" />
      <p className="flex-1 text-sm font-medium text-danger">{message}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}
