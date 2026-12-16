"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { SessionManager, type SessionView } from "@/components/auth/SessionManager";
import { tokenStore } from "@/lib/token-store";

/** My sessions container: list and revoke refresh-token sessions. */
export default function SessionsPage() {
  const queryClient = useQueryClient();

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });

  const sessionsQuery = useQuery<SessionView[]>({
    queryKey: ["auth-sessions"],
    queryFn: () => apiClient.get<SessionView[]>("/auth/sessions"),
    enabled: meQuery.data !== undefined,
  });

  const revokeMutation = useMutation({
    mutationFn: (session: SessionView) =>
      apiClient.delete<{ revoked: boolean }>(`/auth/sessions/${session.id}`),
    onSuccess: (_data, session) => {
      if (session.isCurrent) {
        tokenStore.clearTokens();
        window.location.href = "/login";
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["auth-sessions"] });
    },
  });

  return (
    <RoleGuard user={meQuery.data}>
      {sessionsQuery.isError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load your sessions.
        </p>
      ) : (
        <SessionManager
          sessions={sessionsQuery.data ?? []}
          isLoading={sessionsQuery.isLoading}
          onRevoke={(session) => revokeMutation.mutate(session)}
        />
      )}
    </RoleGuard>
  );
}
