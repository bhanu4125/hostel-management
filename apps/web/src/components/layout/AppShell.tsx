"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import type { AuthUser } from "@/lib/api-client";
import { tokenStore } from "@/lib/token-store";
import { NAV_ITEMS, visibleNavItems, type NavItem } from "@/lib/nav";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Avatar } from "@/components/users/Avatar";
import { ThemeToggle } from "./ThemeToggle";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useI18n } from "./I18nProvider";
import { CommandPalette } from "./CommandPalette";
import { RoleBadge } from "./RoleBadge";
import { navIconFor } from "./nav-icons";

export interface AppShellProps {
  user: AuthUser;
  children: ReactNode;
  /** Defaults to clearing tokens and routing to /login. */
  onSignOut?: () => void;
}

const COLLAPSE_KEY = "hms.sidebar.collapsed";

function NavList({
  items,
  activePath,
  onNavigate,
  collapsed = false,
}: {
  items: NavItem[];
  activePath: string;
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const active = activePath === item.href;
        const Icon = navIconFor(item);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              {...(onNavigate ? { onClick: onNavigate } : {})}
              aria-current={active ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-all duration-150 ${
                active
                  ? "bg-accent font-semibold text-white shadow-xs"
                  : "text-ink-muted hover:bg-surface-secondary hover:text-ink"
              } ${collapsed ? "justify-center px-2" : ""}`}
            >
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className={collapsed ? "sr-only" : "truncate"}>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Role-aware application shell: a collapsible icon sidebar (desktop),
 * a sticky topbar with page context and quick controls, and a mobile
 * drawer. Navigation is filtered by the shared permission matrix, so
 * each role sees exactly the areas its API permissions allow.
 */
export function AppShell({ user, children, onSignOut }: AppShellProps) {
  const { t } = useI18n();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const items = visibleNavItems(user.role);

  // Collapsed state hydrates after mount so SSR markup matches the client.
  useEffect(() => {
    try {
      if (window.localStorage.getItem(COLLAPSE_KEY) === "1") setCollapsed(true);
    } catch {
      /* storage unavailable — stay expanded */
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch {
      /* storage unavailable — keep the in-memory preference */
    }
  }, [collapsed]);

  useEffect(() => {
    if (!drawerOpen) return;
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") setDrawerOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen]);

  const activeHref = useMemo(() => {
    const matches = NAV_ITEMS.filter(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    );
    if (matches.length === 0) return "/dashboard";
    return matches.reduce((best, item) => (item.href.length > best.href.length ? item : best))
      .href;
  }, [pathname]);

  const pageTitle = useMemo(
    () => NAV_ITEMS.find((item) => item.href === activeHref)?.label ?? "Dashboard",
    [activeHref],
  );

  function handleSignOut(): void {
    if (onSignOut) {
      onSignOut();
      return;
    }
    tokenStore.clearTokens();
    router.push("/login");
  }

  const brand = (
    <div
      className={`flex items-center gap-2.5 border-b border-hairline pb-4 ${
        collapsed ? "justify-center" : ""
      }`}
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent text-xs font-bold tracking-wide text-white">
        HMS
      </div>
      {!collapsed ? (
        <div className="min-w-0">
          <p className="truncate font-serif text-base font-bold leading-tight text-navy">HMS</p>
          <p className="truncate text-[11px] text-ink-muted">Hostel Management Portal</p>
        </div>
      ) : null}
    </div>
  );

  const nav = (
    <nav aria-label="Primary" className="flex-1 overflow-y-auto">
      {!collapsed ? (
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          Pages
        </p>
      ) : null}
      <NavList items={items} activePath={activeHref} collapsed={collapsed} />
    </nav>
  );

  return (
    <div className="min-h-screen bg-surface-secondary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-hairline bg-surface px-4 py-5 transition-all duration-300 md:flex ${
          collapsed ? "w-[76px]" : "w-64"
        }`}
      >
        {brand}
        <div className="mt-5 flex min-h-0 flex-1 flex-col">{nav}</div>
        {!collapsed ? (
          <div className="mt-4 border-t border-hairline pt-4">
            <p className="truncate text-sm font-medium">{user.fullName}</p>
            <p className="truncate text-xs text-ink-muted">{user.email}</p>
            <div className="mt-2">
              <RoleBadge role={user.role} />
            </div>
          </div>
        ) : null}
      </aside>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 animate-fade-in bg-ink/45 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            aria-label="Mobile navigation"
            className="absolute inset-y-0 left-0 flex w-72 animate-slide-up flex-col border-r border-hairline bg-surface px-4 py-6 shadow-lg"
          >
            <div className="flex items-start justify-between">
              {brand}
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setDrawerOpen(false)}
                className="rounded-md px-2 py-1 text-lg text-ink-muted transition hover:bg-surface-secondary hover:text-ink"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Primary mobile" className="mt-8 flex-1 overflow-y-auto">
              <NavList
                items={items}
                activePath={activeHref}
                onNavigate={() => setDrawerOpen(false)}
              />
            </nav>
            <div className="mt-4 border-t border-hairline pt-4">
              <p className="truncate text-sm font-medium">{user.fullName}</p>
              <p className="truncate text-xs text-ink-muted">{user.email}</p>
              <div className="mt-2">
                <RoleBadge role={user.role} />
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Content column */}
      <div className={`transition-all duration-300 ${collapsed ? "md:pl-[76px]" : "md:pl-64"}`}>
        <header className="sticky top-0 z-30 border-b border-hairline bg-surface/85 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 md:px-8">
            <button
              type="button"
              aria-expanded={drawerOpen}
              aria-label="Open navigation"
              onClick={() => setDrawerOpen(true)}
              className="rounded-md border border-hairline p-2 text-ink transition hover:bg-surface-secondary md:hidden"
            >
              <Menu aria-hidden="true" className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setCollapsed((value) => !value)}
              className="hidden rounded-md border border-hairline p-2 text-ink-muted transition hover:bg-surface-secondary hover:text-ink md:inline-flex"
            >
              {collapsed ? (
                <PanelLeftOpen aria-hidden="true" className="h-4 w-4" />
              ) : (
                <PanelLeftClose aria-hidden="true" className="h-4 w-4" />
              )}
            </button>
            <div className="min-w-0">
              <p className="truncate font-serif text-lg font-semibold leading-tight tracking-tight text-ink">
                {pageTitle}
              </p>
              <p className="hidden truncate text-xs text-ink-muted sm:block">
                {user.fullName} · {user.email}
              </p>
            </div>
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <CommandPalette items={items} onNavigate={(href) => router.push(href)} />
              <LanguageSwitcher />
              <ThemeToggle />
              <NotificationBell />
              <div className="hidden items-center gap-2 border-l border-hairline pl-2 lg:flex">
                <Avatar
                  userId={user.id}
                  fullName={user.fullName}
                  avatarFileId={user.avatarFileId}
                  size="sm"
                />
                <RoleBadge role={user.role} />
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-md border border-hairline px-3 py-1.5 text-sm text-ink transition hover:border-danger/40 hover:text-danger"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
                <span>{t("signOut")}</span>
              </button>
            </div>
          </div>
        </header>
        <main id="main-content" className="px-4 py-6 md:px-8 lg:px-10">
          <div key={pathname} className="page-enter mx-auto w-full max-w-[1440px]">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
