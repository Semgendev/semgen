import { expect, test } from "@playwright/test";

import { openLandingMenuIfCollapsed } from "./landing-menu";

test("user can switch the interface to French and back to English", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Videos edited like a pro");

  await openLandingMenuIfCollapsed(page);
  await page.getByRole("button", { name: "Change language" }).click();
  await page.getByRole("menuitem", { name: "Français" }).click();

  await expect(page).toHaveURL(/\/fr$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tes vidéos montées");

  await openLandingMenuIfCollapsed(page);
  await page.getByRole("button", { name: "Changer la langue" }).click();
  await page.getByRole("menuitem", { name: "English" }).click();

  await expect(page).toHaveURL(/\/en$/);
});
