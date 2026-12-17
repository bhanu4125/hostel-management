import { describe, expect, it } from "vitest";
import { nextTheme, resolveInitialTheme, THEME_INIT_SCRIPT } from "./theme";

describe("resolveInitialTheme", () => {
  it("stored choice always wins over the OS preference", () => {
    expect(resolveInitialTheme("dark", false)).toBe("dark");
    expect(resolveInitialTheme("light", true)).toBe("light");
  });

  it("falls back to the OS preference when nothing is stored", () => {
    expect(resolveInitialTheme(null, true)).toBe("dark");
    expect(resolveInitialTheme(null, false)).toBe("light");
    expect(resolveInitialTheme("bogus", true)).toBe("dark");
  });
});

describe("nextTheme", () => {
  it("toggles both ways", () => {
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("light");
  });
});

describe("THEME_INIT_SCRIPT", () => {
  it("references the same storage key and dark class", () => {
    expect(THEME_INIT_SCRIPT).toContain("hms-theme");
    expect(THEME_INIT_SCRIPT).toContain('classList.add("dark")');
    expect(THEME_INIT_SCRIPT).toContain("prefers-color-scheme: dark");
  });
});
