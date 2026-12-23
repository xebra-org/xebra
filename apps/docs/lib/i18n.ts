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

/**
 * The translations that are served. Add a language here once a native speaker has reviewed its pages
 * (docs/i18n/glossary.md); until then its pages get no address, link or sitemap entry.
 */
export const PUBLISHED_TRANSLATIONS: readonly string[] = [];

export function isPublished(lang: string | undefined, published = PUBLISHED_TRANSLATIONS): boolean {
  return !lang || lang === i18n.defaultLanguage || published.includes(lang);
}

export const languageNames: Record<string, string> = {
  en: "English",
  es: "Español",
  pt: "Português",
};
