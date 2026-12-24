import { i18n, isPublished } from "./i18n";
import { source } from "./source";

/** Every language a page exists in, English first. */
export function pageTranslations(slugs: string[]): { lang: string; url: string }[] {
  return i18n.languages
    .filter((lang) => isPublished(lang))
    .flatMap((lang) => {
      const page = source.getPage(slugs, lang);
      return page ? [{ lang, url: page.url }] : [];
    });
}

/** The pages served under `/<lang>/docs`: every translation that exists. */
export function translatedParams(): { lang: string; slug: string[] }[] {
  return i18n.languages
    .filter((lang) => lang !== i18n.defaultLanguage && isPublished(lang))
    .flatMap((lang) => source.getPages(lang).map((page) => ({ lang, slug: page.slugs })));
}
