import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * The same two checks the home page gets, for the other pages: WCAG 2.2 AA by axe and no sideways
 * scroll, at the widths in playwright.config.ts (320 px first of all). No wallet is connected.
 */
const PAGES = [
  "/claim",
  "/recover",
  "/transfers",
  // The first receipt the record lists, found through /transfers.
  "/transfers/:tx",
  "/fees",
  "/near-intents",
  "/sui",
];

for (const theme of ["light", "dark"] as const) {
  for (const path of PAGES) {
    test.describe(`${path} (${theme} theme)`, () => {
      test.beforeEach(async ({ page }) => {
        // Nothing here depends on a live chain: the app's own API answers "nothing", and requests
        // that leave the site are dropped.
        await page.route("**/api/**", (route) =>
          route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
        );
        await page.route(
          (url) => url.hostname !== "127.0.0.1",
          (route) => route.abort(),
        );
        await page.addInitScript((chosen) => localStorage.setItem("xebra-theme", chosen), theme);
        let target = path;
        if (path === "/transfers/:tx") {
          await page.goto("/transfers", { waitUntil: "networkidle" });
          const link = page.locator('a[href^="/transfers/"]').first();
          test.skip((await link.count()) === 0, "the transfers record could not be read");
          target = (await link.getAttribute("href")) ?? path;
        }
        const res = await page.goto(target, { waitUntil: "networkidle" });
        test.skip(path === "/sui" && res?.status() === 404, "/sui is switched off in this build");
        expect(res?.ok(), `${path} answered ${res?.status()}`).toBe(true);
        await expect(page.locator("h1, h2").first()).toBeVisible();
      });

      test("has no horizontal overflow", async ({ page }) => {
        const { scrollWidth, clientWidth, offenders } = await page.evaluate(() => {
          const root = document.documentElement;
          const width = root.clientWidth;
          const offenders = [...document.body.querySelectorAll<HTMLElement>("*")]
            .filter((el) => el.getBoundingClientRect().right > width + 1)
            .slice(0, 5)
            .map((el) => `${el.tagName.toLowerCase()}.${el.getAttribute("class") ?? ""}`);
          return { scrollWidth: root.scrollWidth, clientWidth: width, offenders };
        });
        expect(scrollWidth, `widest: ${offenders.join(", ")}`).toBeLessThanOrEqual(clientWidth);
      });

      test("has no WCAG 2.2 AA axe violations", async ({ page }) => {
        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(
          violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
        ).toEqual([]);
      });
    });
  }
}
