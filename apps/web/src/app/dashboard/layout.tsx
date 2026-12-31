"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { tokenStore } from "@/lib/token-store";

/**
 * Protected dashboard segment: resolves the current user from the API
 * (401s are handled by RoleGuard as "signed out"), then renders the
 * role-aware shell. No token at all short-circuits straight to the guard.
 */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  // The SSR pass always sees an empty token store (memory fallback), while the
  // browser may already hold a token in localStorage. Defer the real check until
  // after hydration so the first client render matches the server markup.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const hasToken = hydrated && tokenStore.getAccessToken() !== null;
  const {
    data: user,
    isLoading,
    isError,
  } = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
    enabled: hasToken,
    retry: false,
  });

  if (!hydrated || !hasToken || isError) {
    return <RoleGuard user={null}>{children}</RoleGuard>;
  }
  if (isLoading || !user) {
    return <RoleGuard user={undefined}>{children}</RoleGuard>;
  }
  return <AppShell user={user}>{children}</AppShell>;
}
