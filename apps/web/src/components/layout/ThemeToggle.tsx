"use client";

import { useEffect, useState } from "react";
import { nextTheme, resolveInitialTheme, THEME_STORAGE_KEY, type ThemeName } from "@/lib/theme";

/**
 * Dark-mode toggle: flips the `.dark` class on <html> (CSS-variable palette
 * in globals.css) and persists the choice. The pre-paint script in the root
 * layout applies the same resolution before hydration to avoid flashing.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeName>("light");

  useEffect(() => {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(resolveInitialTheme(stored, prefersDark));
  }, []);

  function toggle(): void {
    const next = nextTheme(theme);
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  }

  const isDark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={isDark}
      className="rounded-sm border border-hairline px-3 py-1.5 text-sm hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-accent"
    >
      {isDark ? "☀ Light" : "🌙 Dark"}
    </button>
  );
}
