"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useI18n } from "@/components/layout/I18nProvider";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { tokenStore } from "@/lib/token-store";

const MODULE_TABS = [
  { label: "PROFILE", href: "/dashboard", active: true },
  { label: "ATTENDANCE", href: "/dashboard/rollcall", active: false },
  { label: "FEES", href: "/dashboard/fees", active: false },
  { label: "ROOMS", href: "/dashboard/rooms", active: false },
  { label: "ALLOCATIONS", href: "/dashboard/allocations", active: false },
  { label: "GATE PASS", href: "/dashboard/gate-passes", active: false },
  { label: "MESS", href: "/dashboard/mess", active: false },
  { label: "COMPLAINTS", href: "/dashboard/complaints", active: false },
  { label: "NOTICES", href: "/dashboard/notices", active: false },
] as const;

export default function DashboardPage() {
  const { t } = useI18n();
  const hasToken = tokenStore.getAccessToken() !== null;
  const { data: user } = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
    enabled: hasToken,
    retry: false,
  });

  return (
    <main className="space-y-4">
      <div className="rounded-sm border border-hairline bg-surface p-4 shadow-xs">
        {/* Horizontal ERP Tab Strip */}
        <nav aria-label="Module tabs" className="flex flex-wrap items-center gap-1 border-b border-hairline pb-3">
          {MODULE_TABS.map((tab) => (
            <Link
              key={tab.label}
              href={tab.href}
              className={`px-3.5 py-2 text-xs font-semibold tracking-wide transition ${
                tab.active
                  ? "bg-accent text-white"
                  : "text-ink hover:bg-surface-secondary"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>

        {/* 3-Column Academic ERP Profile & Status Layout */}
        <div className="mt-4 grid gap-6 lg:grid-cols-12">
          {/* Left Profile Card */}
          <div className="flex flex-col items-center rounded-sm border border-hairline bg-surface p-6 text-center lg:col-span-3">
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-surface-secondary text-ink">
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-16 w-16 text-ink" aria-hidden="true">
                <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
              </svg>
            </div>
            <h1 className="mt-4 text-base font-bold uppercase tracking-wide text-navy">
              {user?.fullName ?? t("dashboardTitle")}
            </h1>
            <p className="mt-1 text-xs text-ink-muted">
              Role: <span className="font-semibold text-ink">{user?.role ?? "PORTAL"}</span>
            </p>
          </div>

          {/* Center Academic / Hostel Details */}
          <div className="rounded-sm border border-hairline bg-surface p-6 lg:col-span-6">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <h2 className="text-xl font-normal text-ink">Hostel &amp; Portal Details</h2>
              <Link
                href="/dashboard/allocations"
                className="rounded-sm bg-success px-3 py-1 text-xs font-semibold text-white transition hover:opacity-90"
              >
                Manage
              </Link>
            </div>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex gap-2">
                <dt className="text-ink-muted">Academic Year :</dt>
                <dd className="text-navy">2026-27</dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-ink-muted">Portal Role :</dt>
                <dd className="text-navy">{user?.role ?? "Authenticated User"}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-ink-muted">Hostel Session :</dt>
                <dd className="text-navy">2026-ODD Semester</dd>
              </div>
              <div className="flex items-center gap-2">
                <dt className="text-ink-muted">Status :</dt>
                <dd>
                  <span className="rounded-full bg-warning px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    Active
                  </span>
                </dd>
              </div>
            </dl>

            <h3 className="mt-7 border-b border-hairline pb-2 text-lg font-normal text-warning">
              Personal Details
            </h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex gap-2">
                <dt className="text-ink-muted">phone :</dt>
                <dd className="text-navy">{user?.phone ?? "Not provided"}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-ink-muted">email :</dt>
                <dd className="text-navy">{user?.email ?? "—"}</dd>
              </div>
            </dl>
          </div>

          {/* Right Numbered Timeline Summary */}
          <div className="rounded-sm border border-hairline bg-surface-secondary/40 p-6 lg:col-span-3">
            <ol className="space-y-6">
              <li className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-white">
                  1
                </span>
                <div>
                  <h3 className="text-base font-normal text-warning">Current</h3>
                  <p className="mt-1 text-xs text-ink-muted">
                    Session: <span className="text-navy">2026-27</span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Overview: <span className="text-navy">{t("dashboardSubtitle")}</span>
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-white">
                  2
                </span>
                <div>
                  <h3 className="text-base font-normal text-warning">Room &amp; Mess</h3>
                  <Link href="/dashboard/mess" className="mt-1 block text-xs text-navy hover:underline">
                    View weekly menu &amp; opt-outs
                  </Link>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-white">
                  3
                </span>
                <div>
                  <h3 className="text-base font-normal text-warning">Fees &amp; Gate Pass</h3>
                  <Link href="/dashboard/fees" className="mt-1 block text-xs text-navy hover:underline">
                    Check invoices &amp; receipts
                  </Link>
                </div>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </main>
  );
}
