"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { AuthUser } from "@/lib/api-client";
import { tokenStore } from "@/lib/token-store";
import { visibleNavItems, type NavItem } from "@/lib/nav";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Avatar } from "@/components/users/Avatar";
import { ThemeToggle } from "./ThemeToggle";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useI18n } from "./I18nProvider";
import { CommandPalette } from "./CommandPalette";
import { RoleBadge } from "./RoleBadge";

export interface AppShellProps {
  user: AuthUser;
  children: ReactNode;
  /** Defaults to clearing tokens and routing to /login. */
  onSignOut?: () => void;
}

function NavList({
  items,
  activePath,
  onNavigate,
}: {
  items: NavItem[];
  activePath: string;
  onNavigate?: () => void;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const active = activePath === item.href;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              {...(onNavigate ? { onClick: onNavigate } : {})}
              aria-current={active ? "page" : undefined}
              className={`block rounded-sm px-3 py-2 text-sm transition ${
                active
                  ? "bg-accent font-semibold text-white"
                  : "text-ink-muted hover:bg-surface-secondary hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Role-aware application shell: hairline sidebar (desktop), topbar with
 * the signed-in user's role badge, and a mobile drawer. Navigation is
 * filtered by the shared permission matrix, so each of the six roles sees
 * exactly the areas its API permissions allow.
 */
export function AppShell({ user, children, onSignOut }: AppShellProps) {
  const { t } = useI18n();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const items = visibleNavItems(user.role);

  useEffect(() => {
    if (!drawerOpen) return;
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") setDrawerOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen]);

  function handleSignOut(): void {
    if (onSignOut) {
      onSignOut();
      return;
    }
    tokenStore.clearTokens();
    router.push("/login");
  }

  const brand = (
    <div className="flex items-center gap-2.5 border-b border-hairline pb-4">
      <div className="flex h-9 w-9 items-center justify-center rounded-sm bg-navy text-xs font-bold text-white">
        HMS
      </div>
      <div className="min-w-0">
        <p className="truncate font-serif text-base font-bold leading-tight text-navy">HMS</p>
        <p className="truncate text-[11px] text-ink-muted">Hostel Management Portal</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-secondary">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-hairline bg-surface px-4 py-5 md:flex">
        {brand}
        <p className="mt-5 px-3 text-xs font-semibold uppercase tracking-wider text-ink">Pages</p>
        <nav aria-label="Primary" className="mt-2 overflow-y-auto">
          <NavList items={items} activePath={pathname} />
        </nav>
        <div className="mt-auto border-t border-hairline pt-4">
          <p className="truncate text-sm font-medium">{user.fullName}</p>
          <p className="truncate text-xs text-ink-muted">{user.email}</p>
          <div className="mt-2">
            <RoleBadge role={user.role} />
          </div>
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setDrawerOpen(false)} />
          <aside
            aria-label="Mobile navigation"
            className="absolute inset-y-0 left-0 w-64 border-r border-hairline bg-surface px-4 py-6 shadow-none"
          >
            <div className="flex items-center justify-between">
              {brand}
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setDrawerOpen(false)}
                className="rounded-sm px-2 py-1 text-lg text-ink-muted hover:bg-surface-secondary"
              >
                ×
              </button>
            </div>
            <nav aria-label="Primary mobile" className="mt-8">
              <NavList
                items={items}
                activePath={pathname}
                onNavigate={() => setDrawerOpen(false)}
              />
            </nav>
            <div className="mt-auto border-t border-hairline pt-4">
              <RoleBadge role={user.role} />
            </div>
          </aside>
        </div>
      ) : null}

      {/* Content column */}
      <div className="md:pl-64">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-hairline bg-surface px-4 py-3 md:px-8">
          <button
            type="button"
            aria-expanded={drawerOpen}
            aria-label="Open navigation"
            onClick={() => setDrawerOpen(true)}
            className="rounded-sm border border-hairline px-3 py-1.5 text-sm md:hidden"
          >
            Menu
          </button>
          <p className="font-serif font-bold md:hidden">HMS Portal</p>
          <p className="hidden text-sm uppercase tracking-wide text-ink-muted md:block">
            {user.fullName}
          </p>
          <div className="flex items-center gap-3">
            <CommandPalette items={items} onNavigate={(href) => router.push(href)} />
            <LanguageSwitcher />
            <ThemeToggle />
            <NotificationBell />
            <Avatar
              userId={user.id}
              fullName={user.fullName}
              avatarFileId={user.avatarFileId}
              size="sm"
            />
            <span className="hidden text-sm text-ink-muted sm:block">{user.email}</span>
            <RoleBadge role={user.role} />
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-sm border border-hairline px-3 py-1.5 text-sm hover:bg-surface-secondary"
            >
              {t("signOut")}
            </button>
          </div>
        </header>
        <div className="px-4 py-6 md:px-8">{children}</div>
      </div>
    </div>
  );
}
