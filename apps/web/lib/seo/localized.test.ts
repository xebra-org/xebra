import { describe, expect, it } from "vitest";
import { LOCALIZED_PAGES, localizedDoc, localizedParams, routeLocales } from "./localized";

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
    expect(routeLocales(["en", "es", "pt-BR", "fr"])).toEqual(["es", "pt-BR"]);
  });
});
