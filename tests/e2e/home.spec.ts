import { expect, test } from "@playwright/test";

test("the landing page presents SemGen and leads to sign-up", async ({ page }) => {
  await page.goto("/en");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Videos edited like a pro");
  await expect(page.getByRole("heading", { name: "Before. After." })).toBeVisible();
  await expect(
    page.getByRole("slider", { name: "Drag to compare before and after" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Start for free" }).first().click();
  await expect(page).toHaveURL(/\/en\/login/);
});

test("a FAQ answer opens on click", async ({ page }) => {
  await page.goto("/fr");
  const question = page.getByText("C'est gratuit ?");
  await question.scrollIntoViewIfNeeded();
  await question.click();
  await expect(page.getByText("Tu reçois 10 crédits offerts", { exact: false })).toBeVisible();
});
