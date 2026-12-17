import { expect, test } from "@playwright/test";

/**
 * Smoke flow: the seeded administrator signs in through the real UI and
 * lands on the authenticated dashboard shell. Credentials come from the
 * seed plan (admin@seed.local / SeedPass1!).
 */
test("admin can sign in and reach the dashboard", async ({ page }) => {
  await page.goto("/login");

  await page.getByLabel("Email").fill("admin@seed.local");
  await page.getByLabel("Password").fill("SeedPass1!");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  // Authenticated shell: sidebar navigation for the admin role.
  await expect(page.getByRole("link", { name: "Users" })).toBeVisible();
});

test("wrong password shows an error and stays on the login page", async ({ page }) => {
  await page.goto("/login");

  await page.getByLabel("Email").fill("admin@seed.local");
  await page.getByLabel("Password").fill("Wr0ng!Pass99");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
