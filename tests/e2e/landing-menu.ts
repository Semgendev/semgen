import type { Page } from "@playwright/test";

// On phones the landing header keeps its buttons in the "Menu" panel: open it when it is shown.
export async function openLandingMenuIfCollapsed(page: Page): Promise<void> {
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  if (await menu.isVisible()) await menu.click();
}
