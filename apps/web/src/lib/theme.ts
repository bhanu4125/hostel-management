export type ThemeName = "light" | "dark";

export const THEME_STORAGE_KEY = "hms-theme";

/** Stored choice wins; otherwise follow the OS preference. */
export function resolveInitialTheme(stored: string | null, prefersDark: boolean): ThemeName {
  if (stored === "dark" || stored === "light") return stored;
  return prefersDark ? "dark" : "light";
}

export function nextTheme(current: ThemeName): ThemeName {
  return current === "dark" ? "light" : "dark";
}

/** Inline pre-paint snippet: applies the stored/OS theme before first render. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.classList.add("dark");}catch(e){}})();`;
