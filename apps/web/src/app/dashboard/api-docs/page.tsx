"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiReference, type OpenApiDoc } from "@/components/api-docs/ApiReference";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { ErrorState } from "@/components/ui/ErrorState";
import { apiClient, type AuthUser } from "@/lib/api-client";

/** API reference: renders the live OpenAPI document served by the API. */
export default function ApiDocsPage() {
  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;

  const specQuery = useQuery<OpenApiDoc>({
    queryKey: ["openapi"],
    queryFn: () => apiClient.get<OpenApiDoc>("/openapi.json"),
    enabled: me !== undefined,
  });

  return (
    <RoleGuard user={me} permission="dashboard:read">
      {specQuery.isError ? (
        <ErrorState
          message="Could not load the API reference. Please try again."
          onRetry={() => void specQuery.refetch()}
        />
      ) : (
        <ApiReference spec={specQuery.data ?? null} isLoading={specQuery.isLoading} />
      )}
    </RoleGuard>
  );
}
