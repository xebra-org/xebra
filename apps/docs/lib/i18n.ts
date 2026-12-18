import { defineI18n } from "fumadocs-core/i18n";

/**
 * The docs are English. A few pages also exist in other languages, as `<name>.<lang>.mdx` next to
 * the English file, and are served under `/<lang>/docs`. Nothing falls back to English: a language
 * has only the pages that were translated for it.
 */
export const i18n = defineI18n({
  languages: ["en", "es", "pt"],
  defaultLanguage: "en",
  hideLocale: "default-locale",
  fallbackLanguage: null,
});

export const languageNames: Record<string, string> = {
  en: "English",
  es: "Español",
  pt: "Português",
};
