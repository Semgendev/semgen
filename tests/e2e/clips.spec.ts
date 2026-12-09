import { expect, test } from "@playwright/test";

// The clipping screens are checked on /dev/clips (the real page needs a signed-in account and the
// make-clips task).

test("the form only accepts YouTube, Google Drive and Dropbox links", async ({ page }) => {
  await page.goto("/en/dev/clips");

  const link = page.getByLabel("Video link");
  await link.fill("https://vimeo.com/123456");
  await expect(page.getByText("This link is not supported.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create 5 clips" })).toBeDisabled();

  await link.fill("https://youtu.be/dQw4w9WgXcQ");
  await expect(page.getByRole("button", { name: "Create 5 clips" })).toBeEnabled();

  await link.fill("https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view");
  await page.getByRole("button", { name: "One more clip" }).click();
  await page.getByRole("radio", { name: "60s" }).click();
  await expect(page.getByRole("radio", { name: "60s" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Create 6 clips" })).toBeEnabled();
});

test("a request at work shows its steps and the clips already cut", async ({ page }) => {
  await page.goto("/fr/dev/clips?step=cutting");

  await expect(page.getByRole("progressbar")).toBeVisible();
  await expect(page.getByText("Découpage des clips")).toBeVisible();
  await expect(page.getByRole("link", { name: /Le secret que personne ne dit/ })).toBeVisible();
});

test("a private video says how to share it", async ({ page }) => {
  await page.goto("/fr/dev/clips?step=failed&error=not_public");

  await expect(page.getByText(/Tous les utilisateurs disposant du lien/).last()).toBeVisible();
});
