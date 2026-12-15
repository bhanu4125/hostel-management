"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { MessManagerDashboard } from "@/components/mess/MessManagerDashboard";
import type { MenuEditorValues } from "@/components/mess/MenuEditor";
import type {
  FeedbackSummaryView,
  HeadcountView,
  MessMenuEntryView,
} from "@/components/mess/manager-types";
import { toISODate } from "@/components/mess/mess-types";

/** Mess manager dashboard container: menu schedule, headcount forecast, feedback trends. */
export default function MessManagePage() {
  const queryClient = useQueryClient();
  const today = useMemo(() => toISODate(new Date()), []);
  const [forecastDate, setForecastDate] = useState(today);

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;

  const menusQuery = useQuery<MessMenuEntryView[]>({
    queryKey: ["mess-menus-admin"],
    queryFn: () => apiClient.get<MessMenuEntryView[]>("/mess-menus?page=1&limit=100"),
    enabled: me !== undefined,
  });
  const forecastQuery = useQuery<HeadcountView>({
    queryKey: ["mess-headcount", forecastDate],
    queryFn: () => apiClient.get<HeadcountView>(`/mess-headcount?date=${forecastDate}`),
    enabled: me !== undefined,
  });
  const feedbackQuery = useQuery<FeedbackSummaryView>({
    queryKey: ["mess-feedback-summary"],
    queryFn: () => apiClient.get<FeedbackSummaryView>("/mess-feedback/summary"),
    enabled: me !== undefined,
  });

  const invalidateMenus = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["mess-menus-admin"] }),
      queryClient.invalidateQueries({ queryKey: ["mess-weekly"] }),
      queryClient.invalidateQueries({ queryKey: ["mess-headcount"] }),
    ]);

  function toPayload(values: MenuEditorValues) {
    return {
      mealType: values.mealType,
      items: values.items,
      ...(values.dayOfWeek !== undefined ? { dayOfWeek: values.dayOfWeek } : {}),
      ...(values.specialDate ? { specialDate: values.specialDate } : {}),
      ...(values.effectiveFrom ? { effectiveFrom: values.effectiveFrom } : {}),
      ...(values.effectiveTo ? { effectiveTo: values.effectiveTo } : {}),
    };
  }

  const createMutation = useMutation({
    mutationFn: (values: MenuEditorValues) => apiClient.post("/mess-menus", toPayload(values)),
    onSuccess: () => void invalidateMenus(),
  });
  const updateMutation = useMutation({
    mutationFn: ({ entry, values }: { entry: MessMenuEntryView; values: MenuEditorValues }) =>
      apiClient.patch(`/mess-menus/${entry.id}`, toPayload(values)),
    onSuccess: () => void invalidateMenus(),
  });
  const deactivateMutation = useMutation({
    mutationFn: (entry: MessMenuEntryView) => apiClient.delete(`/mess-menus/${entry.id}`),
    onSuccess: () => void invalidateMenus(),
  });

  const loadError = menusQuery.error ?? forecastQuery.error ?? feedbackQuery.error;

  return (
    <RoleGuard user={me} permission="mess-menus:create">
      {loadError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load the mess dashboard.
        </p>
      ) : (
        <MessManagerDashboard
          entries={menusQuery.data ?? []}
          isLoadingMenus={menusQuery.isLoading}
          forecast={forecastQuery.data ?? null}
          forecastDate={forecastDate}
          isLoadingForecast={forecastQuery.isLoading}
          onForecastDateChange={setForecastDate}
          feedbackSummary={feedbackQuery.data ?? null}
          onCreate={(values) => createMutation.mutate(values)}
          onUpdate={(entry, values) => updateMutation.mutate({ entry, values })}
          onDeactivate={(entry) => deactivateMutation.mutate(entry)}
        />
      )}
    </RoleGuard>
  );
}
