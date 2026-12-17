import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Accessibility audits (axe-core) on the two highest-traffic surfaces:
 * the public login page and the authenticated dashboard shell. Serious
 * and critical violations fail the suite; moderate/minor are reported by
 * axe but tolerated here while the design system matures.
 */
async function expectNoCriticalAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    blocking.map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodes)`),
    "serious/critical axe violations",
  ).toEqual([]);
}

test("login page has no serious accessibility violations", async ({ page }) => {
  await page.goto("/login");
  await expectNoCriticalAxeViolations(page);
});

test("dashboard shell has no serious accessibility violations", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("admin@seed.local");
  await page.getByLabel("Password").fill("SeedPass1!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expectNoCriticalAxeViolations(page);
});
