import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/EmptyState";

export const metadata: Metadata = {
  title: "Offline — Hostel Management System",
};

/** Offline fallback served by the service worker when navigation fails. */
export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl items-center px-4">
      <EmptyState
        title="You are offline"
        description="The hostel office needs a connection for live data. Reconnect and try again — anything you saved locally is untouched."
      >
        <a
          href="/dashboard"
          className="rounded-sm border border-hairline px-3 py-1.5 text-sm font-medium hover:bg-surface-secondary"
        >
          Back to dashboard
        </a>
      </EmptyState>
    </main>
  );
}
