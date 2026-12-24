import { expect, test } from "@playwright/test";

/** The parts of the wallet modal that only a real browser has: the native <dialog>. */
test("opens with focus inside and Escape closes it", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const opener = page.getByRole("button", { name: /^connect wallet to continue$/i }).first();
  await opener.click();

  const modal = page.getByRole("dialog", { name: "Connect a wallet" });
  await expect(modal).toBeVisible();
  await expect.poll(() => modal.evaluate((d) => d.contains(document.activeElement))).toBe(true);

  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();

  // The page still knows it is closed, so it opens again.
  await opener.click();
  await expect(modal).toBeVisible();
});
