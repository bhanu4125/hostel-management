"use client";

import Link from "next/link";

const FEATURES = [
  { title: "Manage Hostel Master Data", href: "/dashboard/rooms" },
  { title: "Manage Allotments & Check-Outs", href: "/dashboard/allocations" },
  { title: "Hostel Attendance & Leave Management", href: "/dashboard/gate-passes" },
  { title: "Hostel Service Automation", href: "/dashboard/complaints" },
  { title: "Hostel Fee Management", href: "/dashboard/fees" },
] as const;

export default function HomePage() {
  return (
    <div className="min-h-screen bg-surface text-ink">
      <header className="border-b border-hairline bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link href="/" className="text-lg font-bold tracking-tight text-navy">
            HMS <span className="text-crimson">Campus</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/register"
              className="text-sm font-medium text-ink-muted transition hover:text-ink"
            >
              Create account
            </Link>
            <Link
              href="/login"
              className="rounded-full bg-navy px-4 py-1.5 text-sm font-medium text-white transition hover:opacity-90"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-20">
        <section className="max-w-2xl">
          <h1 className="text-4xl font-bold tracking-tight text-navy sm:text-5xl">
            Hostel Management
          </h1>
          <p className="mt-4 text-base leading-relaxed text-ink-muted">
            Rooms, allotments, gate passes, mess rebates, maintenance tickets, and fee ledgers in
            one minimal workspace.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="rounded-full bg-crimson px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong"
            >
              Portal Login
            </Link>
            <Link
              href="/register"
              className="rounded-full border border-hairline bg-surface px-6 py-2.5 text-sm font-semibold text-ink transition hover:border-navy"
            >
              Create account
            </Link>
          </div>
        </section>

        <section className="mt-16 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {FEATURES.map((item) => (
            <Link
              key={item.title}
              href={item.href}
              className="rounded-xl border border-hairline bg-surface-secondary/50 p-4 transition hover:border-navy/40 hover:bg-surface"
            >
              <h2 className="text-sm font-semibold leading-snug text-ink">{item.title}</h2>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
