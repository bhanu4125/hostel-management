"use client";

import { useI18n } from "@/components/layout/I18nProvider";

export default function DashboardPage() {
  const { t } = useI18n();
  return (
    <main>
      <h1 className="font-serif text-3xl font-semibold tracking-tight">{t("dashboardTitle")}</h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">
        {t("dashboardSubtitle")}
      </p>
    </main>
  );
}
