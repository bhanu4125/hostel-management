import { render } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { LoginForm } from "./LoginForm";

/**
 * Component-level axe audit for the sign-in form (label association,
 * alert semantics, focusability). Browser-level audits live in e2e/.
 */
describe("LoginForm accessibility", () => {
  it("has no axe violations", async () => {
    const { container } = render(
      <LoginForm
        onLogin={async () => {
          throw new Error("unused");
        }}
      />,
    );
    const results = await axe.run(container, {
      rules: {
        // jsdom cannot compute contrast; the browser suite covers it.
        "color-contrast": { enabled: false },
      },
    });
    const blocking = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical" || v.impact === "moderate",
    );
    expect(blocking.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
