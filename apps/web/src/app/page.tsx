"use client";

import Link from "next/link";
import { useState } from "react";

const FEATURE_CARDS = [
  {
    title: "Manage Hostel Master Data",
    href: "/dashboard/rooms",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-7 w-7" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-4h6v4M9 10h.01M15 10h.01M9 14h.01M15 14h.01" />
      </svg>
    ),
  },
  {
    title: "Manage Allotments & Check-Outs",
    href: "/dashboard/allocations",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-7 w-7" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M5 10V7a2 2 0 012-2h10a2 2 0 012 2v3M4 10v8m16-8v8M4 15h16" />
      </svg>
    ),
  },
  {
    title: "Hostel Attendance & Leave Management",
    href: "/dashboard/gate-passes",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-7 w-7" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    title: "Hostel Service Automation",
    href: "/dashboard/complaints",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-7 w-7" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  {
    title: "Hostel Fee Management",
    href: "/dashboard/fees",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-7 w-7" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
] as const;

export default function HomePage() {
  const [supportOpen, setSupportOpen] = useState(false);

  return (
    <div className="min-h-screen bg-surface text-ink">
      {/* 1. Top Announcement Bar */}
      <div className="w-full bg-navy px-4 py-2 text-xs text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-3 sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-crimson" aria-hidden="true" />
            <span className="font-medium tracking-wide">
              2026–27 Academic Session: Digital Gate Passes, Automated Waitlists &amp; Mess Rebates Live
            </span>
          </div>
          <Link
            href="/login"
            className="rounded-full border border-white/60 px-3 py-0.5 text-[11px] font-semibold tracking-wide text-white transition hover:bg-white hover:text-navy"
          >
            Explore Campus Portal →
          </Link>
        </div>
      </div>

      {/* 2. Sticky White Navbar */}
      <header className="sticky top-0 z-30 border-b border-hairline bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-crimson">
            <span>HMS</span>
            <span className="text-navy">Campus</span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-6 text-sm font-medium text-ink-muted md:flex">
            <a href="#modules" className="transition hover:text-navy">
              Modules
            </a>
            <Link href="/dashboard/allocations" className="transition hover:text-navy">
              Solutions
            </Link>
            <Link href="/dashboard/occupancy" className="transition hover:text-navy">
              Institutions
            </Link>
            <Link href="/dashboard/executive" className="transition hover:text-navy">
              Analytics
            </Link>
            <Link href="/dashboard/api-docs" className="transition hover:text-navy">
              Docs
            </Link>
            <span className="inline-flex items-center gap-1.5">
              <a href="#modules" className="transition hover:text-navy">
                Careers
              </a>
              <span className="rounded-full bg-crimson/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-crimson">
                HIRING
              </span>
            </span>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-full bg-navy px-4 py-2 text-xs font-semibold tracking-wide text-white transition hover:opacity-90 sm:text-sm"
            >
              Portal Login
            </Link>
          </div>
        </div>
      </header>

      {/* 3. Full-Bleed Hero Banner */}
      <main>
        <section className="relative overflow-hidden bg-navy text-white">
          {/* Architectural dorm grid backdrop + left-to-right dark gradient overlay */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_75%_35%,rgba(227,30,36,0.22),transparent_45%),linear-gradient(90deg,#141236_0%,#141236_48%,rgba(20,18,54,0.72)_100%)]"
          />
          <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-white/90">
                Higher-Education Residential Suite
              </span>
              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
                Hostel Management
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-200 sm:text-lg">
                Unify room inventory, FIFO waitlists, QR gate passes, night roll-call, mess
                rebates, SLA maintenance tickets, and fee ledgers in one institutional portal.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href="/login"
                  className="rounded-full bg-crimson px-7 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition hover:bg-accent-strong"
                >
                  REQUEST A DEMO
                </Link>
                <Link
                  href="/login"
                  className="rounded-full border border-white/70 px-7 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-white hover:text-navy"
                >
                  LIVE PORTAL
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 4. 5-Card Feature Strip */}
        <section id="modules" className="mx-auto -mt-10 max-w-7xl px-4 pb-20 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {FEATURE_CARDS.map((card) => (
              <Link
                key={card.title}
                href={card.href}
                className="group flex flex-col items-start justify-between rounded-2xl border border-hairline bg-surface p-6 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-crimson/40 hover:shadow-md"
              >
                <div className="rounded-xl bg-crimson/10 p-3 text-crimson transition group-hover:bg-crimson group-hover:text-white">
                  {card.icon}
                </div>
                <h2 className="mt-4 text-sm font-bold leading-snug text-ink">{card.title}</h2>
              </Link>
            ))}
          </div>
        </section>
      </main>

      {/* 5. Floating Action Button (Quick-Help / Support) */}
      <div className="fixed right-5 bottom-5 z-40 flex flex-col items-end gap-3">
        {supportOpen ? (
          <div
            role="dialog"
            aria-label="Campus Portal Support"
            className="w-72 rounded-2xl border border-hairline bg-surface p-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-navy">Hostel Office Helpdesk</p>
              <button
                type="button"
                onClick={() => setSupportOpen(false)}
                className="text-xs font-semibold text-ink-muted hover:text-ink"
              >
                Close
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Sign in with one of the 6 seeded RBAC demo roles or inspect the REST API reference.
            </p>
            <div className="mt-3 flex gap-2">
              <Link
                href="/login"
                className="rounded-full bg-navy px-3 py-1.5 text-xs font-semibold text-white"
              >
                Portal Login
              </Link>
              <Link
                href="/dashboard/api-docs"
                className="rounded-full border border-hairline px-3 py-1.5 text-xs font-semibold text-ink"
              >
                API Docs
              </Link>
            </div>
          </div>
        ) : null}
        <button
          type="button"
          aria-label="Open support helpdesk"
          onClick={() => setSupportOpen((prev) => !prev)}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-crimson text-white shadow-md transition hover:scale-105 hover:bg-accent-strong"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
        </button>
      </div>
    </div>
  );
}
