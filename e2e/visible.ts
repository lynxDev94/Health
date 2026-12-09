import type { Locator } from "@playwright/test";

/**
 * Only the elements on screen. Next keeps the previous page mounted but hidden (for
 * Back), so text, label and CSS queries can also match that hidden copy and fail in
 * strict mode. Role queries skip hidden elements on their own; wrap every other query:
 * `visible(page.getByText("Saved"))`, `visible(form.getByLabel("Minutes"))`.
 * ESLint enforces this in e2e/ (see eslint.config.mjs).
 */
export function visible(locator: Locator): Locator {
  return locator.filter({ visible: true });
}
