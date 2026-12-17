"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  LOCALE_STORAGE_KEY,
  resolveLocale,
  translate,
  type Locale,
  type MessageKey,
} from "@/lib/i18n";

export interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, params?: Record<string, string>) => string;
}

const DEFAULT_CONTEXT: I18nContextValue = {
  locale: "en",
  setLocale: () => undefined,
  t: (key, params) => translate("en", key, params),
};

/** Defaults to English so components render sensibly outside a provider (tests, storybook). */
const I18nContext = createContext<I18nContextValue>(DEFAULT_CONTEXT);

/**
 * Locale context seeded from localStorage / the browser language and
 * persisted on change. Falls back to English until mounted.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    const candidate = stored ?? window.navigator.language;
    setLocaleState(resolveLocale(candidate));
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale: (next: Locale) => {
        setLocaleState(next);
        window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
      },
      t: (key, params) => translate(locale, key, params),
    }),
    [locale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
