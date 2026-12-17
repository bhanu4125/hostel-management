import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { useI18n } from "./I18nProvider";
import { I18nProvider } from "./I18nProvider";
import { LanguageSwitcher } from "./LanguageSwitcher";

function Probe() {
  const { t, locale } = useI18n();
  useEffect(() => {
    document.title = `${locale}:${t("signOut")}`;
  }, [locale, t]);
  return <p>{t("signOut")}</p>;
}

describe("LanguageSwitcher + I18nProvider", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("switches catalogs, re-renders consumers and persists the choice", async () => {
    render(
      <I18nProvider>
        <LanguageSwitcher />
        <Probe />
      </I18nProvider>,
    );
    expect(await screen.findByText("Sign out")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Language"), { target: { value: "hi" } });

    await waitFor(() => {
      expect(screen.getByText("साइन आउट करें")).toBeTruthy();
    });
    expect(window.localStorage.getItem("hms-locale")).toBe("hi");
    expect(document.title).toBe("hi:साइन आउट करें");
  });

  it("renders English without a provider (default context)", () => {
    render(<LanguageSwitcher />);
    expect(screen.getByLabelText("Language")).toBeTruthy();
  });
});
