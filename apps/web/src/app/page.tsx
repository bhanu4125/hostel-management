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
    <div className="min-h-screen bg-surface-secondary text-ink">
      <header className="border-b border-hairline bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-navy text-xs font-bold text-white">
              HMS
            </span>
            <span className="text-lg font-bold tracking-tight text-navy">
              Hostel Management System
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/register"
              className="rounded-sm border border-hairline bg-surface px-4 py-1.5 text-sm font-medium text-ink transition hover:border-navy"
            >
              Create account
            </Link>
            <Link
              href="/login"
              className="rounded-sm bg-success px-4 py-1.5 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12">
        <section className="rounded-sm border border-hairline bg-surface p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-warning">
            Institutional Residential Portal
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
            Hostel Management
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
            Rooms, allotments, gate passes, mess rebates, maintenance tickets, and fee ledgers in
            one clean institutional workspace.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="rounded-sm bg-accent px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Portal Login
            </Link>
            <Link
              href="/register"
              className="rounded-sm border border-hairline bg-surface px-5 py-2 text-sm font-semibold text-navy transition hover:border-navy"
            >
              Create account
            </Link>
          </div>
        </section>

        <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {FEATURES.map((item, idx) => (
            <Link
              key={item.title}
              href={item.href}
              className="rounded-sm border border-hairline bg-surface p-4 transition hover:border-accent"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-bold text-white">
                {idx + 1}
              </span>
              <h2 className="mt-3 text-sm font-semibold leading-snug text-navy">{item.title}</h2>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
