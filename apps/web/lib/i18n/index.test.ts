import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, localeHref, resolveLocale, t } from "./index";

describe("web i18n foundation", () => {
  it("resolves supported locales and falls back to English", () => {
    expect(resolveLocale(undefined)).toBe("en");
    expect(resolveLocale("es-MX")).toBe("es");
    expect(resolveLocale("pt-BR")).toBe("pt-BR");
    expect(resolveLocale("fr")).toBe("fr");
    expect(resolveLocale("ru-RU")).toBe("ru");
    expect(resolveLocale("de")).toBe("en");
  });

  it("keeps English URLs unprefixed and prefixes other locales", () => {
    expect(localeHref("/fees", DEFAULT_LOCALE)).toBe("/fees");
    expect(localeHref("/fees", "es")).toBe("/es/fees");
    expect(localeHref("/fees", "pt-BR")).toBe("/pt-BR/fees");
  });

  it("falls back to English when a locale catalog omits a key", () => {
    expect(t("layout.skipToContent", "en")).toBe("Skip to content");
    expect(t("layout.skipToContent", "es")).toBe("Ir al contenido");
    expect(t("layout.skipToContent", "pt-BR")).toBe("Ir para o conteúdo");
    expect(t("layout.skipToContent", "fr")).toBe("Aller au contenu");
    expect(t("layout.skipToContent", "ru")).toBe("Перейти к содержимому");
  });
});
