import { describe, expect, it } from "vitest";
import { HUBS } from "./hub-list";
import {
  HUB_TEMPLATES,
  SEO_LOCALES,
  renderLocalizedHub,
  renderLocalizedRoute,
} from "./i18n";
import type { RouteInfo } from "./routes";

const SAMPLE_ROUTE: RouteInfo = {
  slug: "stellar-to-solana",
  from: "stellar",
  to: "solana",
  via: "stellar-wrapper",
  deliveryCapUnits: 250_000,
  deliveryCapNewAccountUnits: 450_000,
};

describe("localized route and hub templates", () => {
  it("renders one route in each supported locale", () => {
    for (const locale of SEO_LOCALES) {
      const doc = renderLocalizedRoute(SAMPLE_ROUTE, locale);
      expect(doc.title).toContain("Stellar");
      expect(doc.title).toContain("Solana");
      expect(doc.markdown).toContain(`# ${doc.title}`);
      expect(HUB_TEMPLATES[locale].title("Stellar")).toContain("Stellar");
    }
    expect(renderLocalizedRoute(SAMPLE_ROUTE, "en").path).toBe("/bridge/stellar-to-solana");
    expect(renderLocalizedRoute(SAMPLE_ROUTE, "es").path).toBe("/es/bridge/stellar-to-solana");
    expect(renderLocalizedRoute(SAMPLE_ROUTE, "pt-BR").path).toBe(
      "/pt-BR/bridge/stellar-to-solana",
    );
    expect(renderLocalizedRoute(SAMPLE_ROUTE, "fr").path).toBe("/fr/bridge/stellar-to-solana");
  });

  it("renders a hub page with localized route links in each supported locale", () => {
    const fromStellar = HUBS.find((h) => h.path === "/usdc-from-stellar")!;
    for (const locale of SEO_LOCALES) {
      const hub = renderLocalizedHub(fromStellar, [SAMPLE_ROUTE], locale);
      expect(hub.title).toContain("Stellar");
      expect(hub.markdown).toContain("Stellar → Solana");
      expect(hub.markdown).toContain(
        locale === "en" ? "/bridge/stellar-to-solana" : `/${locale}/bridge/stellar-to-solana`,
      );
    }
  });

  it("leaves no section empty, and says a claim-only route does not arrive by itself", () => {
    for (const locale of SEO_LOCALES) {
      const { markdown } = renderLocalizedRoute(SAMPLE_ROUTE, locale);
      for (const section of markdown.split(/^## /m).slice(1)) {
        expect(section.split("\n").slice(1).join("").trim()).not.toBe("");
      }
    }
    const claimed = renderLocalizedRoute({ ...SAMPLE_ROUTE, via: "claimed" }, "en");
    expect(claimed.markdown).toContain("does not arrive by itself");
  });
});
