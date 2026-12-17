import { describe, expect, it } from "vitest";
import { resolveLocale, translate } from "./i18n";

describe("resolveLocale", () => {
  it("prefers exact supported locales and language prefixes", () => {
    expect(resolveLocale("hi")).toBe("hi");
    expect(resolveLocale("hi-IN")).toBe("hi");
    expect(resolveLocale("es-ES")).toBe("es");
  });

  it("falls back to English for unsupported or missing values", () => {
    expect(resolveLocale("fr-FR")).toBe("en");
    expect(resolveLocale(null)).toBe("en");
    expect(resolveLocale(undefined)).toBe("en");
  });
});

describe("translate", () => {
  it("returns the requested locale's string", () => {
    expect(translate("hi", "signOut")).toBe("साइन आउट करें");
    expect(translate("es", "dashboardTitle")).toBe("Panel");
  });

  it("interpolates parameters and leaves unknown placeholders intact", () => {
    expect(translate("en", "welcomeUser", { name: "Asha" })).toBe("Welcome, Asha");
    expect(translate("en", "welcomeUser")).toBe("Welcome, {name}");
  });

  it("every catalog covers every English key", async () => {
    const { CATALOGS, EN_MESSAGES } = await import("./i18n");
    for (const locale of ["en", "hi", "es"] as const) {
      expect(Object.keys(CATALOGS[locale]).sort()).toEqual(Object.keys(EN_MESSAGES).sort());
    }
  });
});
