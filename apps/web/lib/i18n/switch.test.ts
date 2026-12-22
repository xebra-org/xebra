import { describe, expect, it } from "vitest";
import { SUPPORTED_LOCALES } from "./index";
import { LOCALE_NAMES, splitLocale, suggestLocale, switchHref } from "./switch";

describe("language switching", () => {
  it("names every supported language in itself", () => {
    expect(SUPPORTED_LOCALES.map((l) => LOCALE_NAMES[l])).toEqual([
      "English",
      "Español",
      "Português",
      "Français",
      "Русский",
    ]);
  });

  it("reads the locale from the path", () => {
    expect(splitLocale("/fees")).toEqual({ locale: "en", path: "/fees" });
    expect(splitLocale("/es")).toEqual({ locale: "es", path: "/" });
    expect(splitLocale("/pt-BR/bridge/a")).toEqual({ locale: "pt-BR", path: "/bridge/a" });
    expect(splitLocale("/security")).toEqual({ locale: "en", path: "/security" });
  });

  it("keeps the page when the language changes", () => {
    expect(switchHref("/fees", "es")).toBe("/es/fees");
    expect(switchHref("/es/fees", "pt-BR")).toBe("/pt-BR/fees");
    expect(switchHref("/es/fees", "en")).toBe("/fees");
    expect(switchHref("/", "es")).toBe("/es");
    expect(switchHref("/es", "en")).toBe("/");
  });

  it("suggests the remembered choice, then the browser's language", () => {
    const all = SUPPORTED_LOCALES;
    expect(suggestLocale("es", ["pt-PT"], "en", all)).toBe("es");
    expect(suggestLocale(null, ["de-DE", "pt-PT"], "en", all)).toBe("pt-BR");
    expect(suggestLocale(null, ["fr-FR", "pt-PT"], "en", all)).toBe("fr");
    expect(suggestLocale(null, ["es-MX"], "es", all)).toBeNull();
    expect(suggestLocale(null, ["de-DE"], "es", all)).toBeNull();
    expect(suggestLocale("es", ["es"], "en", ["en"])).toBeNull();
  });
});
