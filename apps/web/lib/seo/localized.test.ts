import { describe, expect, it } from "vitest";
import {
  LOCALIZED_PAGES,
  localizedDoc,
  localizedHub,
  localizedParams,
  pageLocales,
  routeLocales,
} from "./localized";
import type { RouteInfo } from "./routes";

describe("translated written pages", () => {
  it("builds none while no language is published", () => {
    expect(localizedParams()).toEqual([]);
    expect(routeLocales()).toEqual([]);
  });

  it("has a non-empty page for everything a published language would build", () => {
    const params = localizedParams(["es", "pt-BR", "fr", "ru"]);
    expect(params).toHaveLength(3 * LOCALIZED_PAGES.length);
    for (const { locale, page } of params) {
      const doc = localizedDoc(locale, page);
      expect(doc?.title).toBeTruthy();
      expect(doc?.markdown).toMatch(/^# .+\n\n\S/);
    }
  });

  it("has no page for a language or path without a translation", () => {
    expect(localizedDoc("ru", "fees")).toBeUndefined();
    expect(localizedDoc("es", "terms")).toBeUndefined();
  });

  it("builds route pages only in the languages that have a route template", () => {
    expect(routeLocales(["en", "es", "pt-BR", "fr", "ru"])).toEqual(["es", "pt-BR", "fr", "ru"]);
  });
});

describe("translated chain hubs", () => {
  const route: RouteInfo = {
    slug: "stellar-to-solana",
    from: "stellar",
    to: "solana",
    via: "stellar-wrapper",
    deliveryCapUnits: 250_000,
    deliveryCapNewAccountUnits: 450_000,
  };

  it("builds none while no language is published", () => {
    expect(localizedHub("es", "usdc-from-stellar", [route])).toBeUndefined();
    expect(pageLocales("/usdc-from-stellar")).toEqual([]);
  });

  it("builds a hub only for a chain a route serves, under its English path", () => {
    const doc = localizedHub("fr", "usdc-from-stellar", [route], ["fr"]);
    expect(doc?.path).toBe("/usdc-from-stellar");
    expect(doc?.markdown).toContain("(/fr/bridge/stellar-to-solana)");
    expect(localizedHub("fr", "usdc-from-sui", [route], ["fr"])).toBeUndefined();
    expect(localizedHub("fr", "usdc-from-stellar", [route], ["es"])).toBeUndefined();
  });

  it("names the hub's languages as alternates", () => {
    expect(pageLocales("/usdc-from-stellar", undefined, ["es", "ru"])).toEqual(["en", "es", "ru"]);
  });
});
