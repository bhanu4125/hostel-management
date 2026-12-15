"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { hasPermission } from "@hms/shared";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { StudentMessPortal } from "@/components/mess/StudentMessPortal";
import type { OptOutChange } from "@/components/mess/OptOutCalendar";
import {
  addDaysISO,
  buildCalendarDays,
  mondayOfISO,
  toISODate,
  type MealOptOutView,
  type RebateSummary,
  type ResolvedDayMenu,
} from "@/components/mess/mess-types";

/** Student mess portal: weekly menu, opt-out calendar + rebate, meal ratings. */
export default function MessPage() {
  const queryClient = useQueryClient();
  const today = useMemo(() => toISODate(new Date()), []);
  const [weekStart, setWeekStart] = useState(() => mondayOfISO(today));

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;

  const weekEnd = addDaysISO(weekStart, 6);
  const month = today.slice(0, 7);

  const menuQuery = useQuery<ResolvedDayMenu[]>({
    queryKey: ["mess-weekly", weekStart],
    queryFn: () => apiClient.get<ResolvedDayMenu[]>(`/mess-menus/weekly?weekStart=${weekStart}`),
    enabled: me !== undefined,
  });

  const optOutsQuery = useQuery<MealOptOutView[]>({
    queryKey: ["meal-opt-outs", weekStart],
    queryFn: () =>
      apiClient.get<MealOptOutView[]>(
        `/meal-opt-outs?page=1&limit=100&from=${weekStart}&to=${weekEnd}`,
      ),
    enabled: me !== undefined,
  });

  const rebateQuery = useQuery<RebateSummary>({
    queryKey: ["rebate-summary", month],
    queryFn: () => apiClient.get<RebateSummary>(`/meal-opt-outs/rebate/summary?month=${month}`),
    enabled: me !== undefined,
  });

  const invalidateOptOuts = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["meal-opt-outs"] }),
      queryClient.invalidateQueries({ queryKey: ["rebate-summary"] }),
    ]);

  const createOptOut = useMutation({
    mutationFn: (change: OptOutChange) =>
      apiClient.post("/meal-opt-outs", { date: change.date, mealType: change.mealType }),
    onSuccess: () => void invalidateOptOuts(),
  });
  const deleteOptOut = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/meal-opt-outs/${id}`),
    onSuccess: () => void invalidateOptOuts(),
  });
  const rateMutation = useMutation({
    mutationFn: (values: { date: string; mealType: string; rating: number; comment: string }) =>
      apiClient.post("/mess-feedback", { ...values, comment: values.comment || null }),
  });

  function handleApply(additions: OptOutChange[], removals: OptOutChange[]): void {
    for (const change of additions) createOptOut.mutate(change);
    const current = optOutsQuery.data ?? [];
    for (const change of removals) {
      const existing = current.find(
        (o) => o.date.slice(0, 10) === change.date && o.mealType === change.mealType,
      );
      if (existing) deleteOptOut.mutate(existing.id);
    }
  }

  const days = useMemo(
    () => buildCalendarDays(weekStart, optOutsQuery.data ?? [], today),
    [weekStart, optOutsQuery.data, today],
  );

  return (
    <RoleGuard user={me} permission="mess-menus:read">
      {menuQuery.isError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load the weekly menu.
        </p>
      ) : (
        <StudentMessPortal
          week={menuQuery.data ?? []}
          weekStart={weekStart}
          days={days}
          rebateSummary={rebateQuery.data ?? null}
          today={today}
          canManageMenus={me ? hasPermission(me.role, "mess-menus:create") : false}
          isLoading={menuQuery.isLoading}
          onPrevWeek={() => setWeekStart(addDaysISO(weekStart, -7))}
          onNextWeek={() => setWeekStart(addDaysISO(weekStart, 7))}
          onApplyOptOuts={handleApply}
          onRateMeal={(values) => rateMutation.mutate(values)}
        />
      )}
    </RoleGuard>
  );
}
