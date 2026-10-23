import { expect, test } from "@playwright/test";

// The export panel is checked on /dev/export, which builds each job state from the URL (the real
// page needs a signed-in account with a transcribed video).

test("a failed 1080p export says that no credit was taken", async ({ page }) => {
  await page.goto("/en/dev/export?job=failed&q=1080p");

  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("alert")).toContainText("No credits were taken");
  await expect(panel.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("a failed 4K export says the credits are refunded", async ({ page }) => {
  await page.goto("/en/dev/export?job=failed&q=4k");

  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Your credits are refunded",
  );
});

test("a lack of credits is told as such", async ({ page }) => {
  await page.goto("/fr/dev/export?job=insufficient&q=4k");

  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Pas assez de crédits");
});

test("the panel offers the formats and updates the size", async ({ page }) => {
  await page.goto("/en/dev/export");

  const panel = page.getByRole("dialog");
  await expect(panel.getByText("1920 × 1080 · 30 fps · MP4")).toBeVisible();

  // each setting opens its own menu, one at a time
  await panel.getByRole("button", { name: /^Format/ }).click();
  const formats = panel.getByRole("radiogroup", { name: "Format" });
  await expect(formats.getByRole("radio", { name: "Original · 16:9" })).toBeVisible();
  // the source's own shape is not offered twice
  await expect(formats.getByRole("radio", { name: "Horizontal 16:9" })).toHaveCount(0);

  await formats.getByRole("radio", { name: "Vertical 9:16" }).click();
  await expect(panel.getByText("1080 × 1920 · 30 fps · MP4")).toBeVisible();
  await expect(panel.getByText("1080 × 1920 px")).toBeVisible();

  // the framing comes with the format, cropped unless asked otherwise
  const framing = panel.getByRole("radiogroup", { name: "Framing" });
  await expect(framing.getByRole("radio", { name: /^Crop/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await framing.getByRole("radio", { name: /^Blurred background/ }).click();
  await expect(panel.getByRole("button", { name: /^Format/ })).toContainText("9:16 · Blurred");

  // closing the format closes its framing too
  await panel.getByRole("button", { name: /^Format/ }).click();
  await expect(framing).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Start the export" })).toBeEnabled();
});

test("a vertical source offers 4:5, square and landscape under its original shape", async ({
  page,
}) => {
  await page.goto("/en/dev/export?src=phone");
  const panel = page.getByRole("dialog");

  await panel.getByRole("button", { name: /^Format/ }).click();
  const formats = panel.getByRole("radiogroup", { name: "Format" });
  await expect(formats.getByRole("radio")).toHaveCount(4);
  await expect(formats.getByRole("radio", { name: "Original · 9:16" })).toBeVisible();
  await formats.getByRole("radio", { name: "Portrait 4:5" }).click();
  await expect(panel.getByText("1080 × 1350 px")).toBeVisible();
  await expect(formats.getByRole("radio", { name: "Square 1:1" })).toBeVisible();
  await expect(formats.getByRole("radio", { name: "Horizontal 16:9" })).toBeVisible();
});

test("4K from a smaller video is explained, not sold", async ({ page }) => {
  await page.goto("/en/dev/export");
  const panel = page.getByRole("dialog");

  await panel.getByRole("button", { name: /^Resolution/ }).click();
  await panel.getByRole("radio", { name: /^4K/ }).click();
  await expect(panel.locator("p", { hasText: "Your video is not 4K" })).toBeVisible();
  await expect(panel.getByRole("radio", { name: "1080p" })).toHaveAttribute("aria-checked", "true");
});

test("4K and 60 fps point to the Business plan, and open with it", async ({ page }) => {
  await page.goto("/en/dev/export?src=uhd");
  let panel = page.getByRole("dialog");

  await panel.getByRole("button", { name: /^Frame rate/ }).click();
  await panel.getByRole("radio", { name: /^60/ }).click();
  await expect(panel.getByText("Included in the Business plan")).toBeVisible();
  await expect(panel.getByRole("radio", { name: /^30/ })).toHaveAttribute("aria-checked", "true");

  await page.goto("/en/dev/export?src=uhd&plan=business");
  panel = page.getByRole("dialog");
  await panel.getByRole("button", { name: /^Resolution/ }).click();
  await panel.getByRole("radio", { name: /^4K/ }).click();
  await panel.getByRole("button", { name: /^Frame rate/ }).click();
  await panel.getByRole("radio", { name: /^60/ }).click();
  await expect(panel.getByText("3840 × 2160 · 60 fps · MP4")).toBeVisible();
  await expect(panel.getByText("Included in the Business plan")).toHaveCount(0);
});

test("the captions are burned in by default, the raw video can be picked", async ({ page }) => {
  await page.goto("/en/dev/export");
  const panel = page.getByRole("dialog");

  const row = panel.getByRole("button", { name: /^Captions/ });
  await expect(row).toContainText("Burned in");
  await row.click();
  const burned = panel.getByRole("radio", { name: /^Burned-in captions/ });
  await expect(burned).toHaveAttribute("aria-checked", "true");
  await panel.getByRole("radio", { name: /^Raw video/ }).click();
  await expect(burned).toHaveAttribute("aria-checked", "false");
  await expect(row).toContainText("Raw video");
});

test("the close button closes the panel", async ({ page }) => {
  await page.goto("/en/dev/export");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("an export that ended earlier opens on the settings, with its download", async ({ page }) => {
  await page.goto("/en/dev/export?job=done&stale=1");
  const panel = page.getByRole("dialog");

  await expect(panel.getByText("Your last export is ready")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Download" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Start the export" })).toBeVisible();
});

test("a running export shows its progress, a finished one offers the download", async ({
  page,
}) => {
  await page.goto("/en/dev/export?job=running");
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");

  await page.goto("/en/dev/export?job=done");
  await expect(page.getByRole("button", { name: "Download" })).toBeVisible();
  await page.getByRole("button", { name: "Make another export" }).click();
  await expect(page.getByRole("button", { name: "Start the export" })).toBeVisible();
});

test("the panel has no blurred backdrop: the page stays sharp behind it", async ({ page }) => {
  await page.goto("/en/dev/export");
  await expect(page.getByRole("dialog")).toBeVisible();

  const blurred = await page.evaluate(() =>
    [...document.querySelectorAll("body *")].some((el) => {
      const filter = getComputedStyle(el).backdropFilter;
      return filter !== "" && filter !== "none";
    }),
  );
  expect(blurred).toBe(false);
});
