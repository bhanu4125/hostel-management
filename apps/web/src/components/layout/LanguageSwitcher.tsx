"use client";

import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";

const LOCALE_LABELS: Record<Locale, string> = {
  en: "EN",
  hi: "हिन्दी",
  es: "ES",
};

/** Compact locale switcher for the app shell; persists via I18nProvider. */
export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();

  return (
    <label className="flex items-center gap-1.5 text-sm text-ink-muted">
      <span className="hidden sm:inline">{t("language")}</span>
      <select
        aria-label={t("language")}
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
        className="rounded-sm border border-hairline bg-surface px-2 py-1.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent"
      >
        {SUPPORTED_LOCALES.map((supported) => (
          <option key={supported} value={supported}>
            {LOCALE_LABELS[supported]}
          </option>
        ))}
      </select>
    </label>
  );
}
