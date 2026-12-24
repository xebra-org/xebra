import type { Metadata } from "next";
import { i18n } from "./i18n";
import { getPageImageUrl } from "./shared";

/**
 * A docs page's metadata. The canonical address is stated on every page: without it Search Console
 * took the docs home for a duplicate of another address. `metadataBase` (app/layout.tsx) makes the
 * path absolute.
 */
export function pageMetadata(
  page: {
    url: string;
    slugs: string[];
    locale?: string;
    data: { title?: string; description?: string };
  },
  translations: { lang: string; url: string }[] = [],
): Metadata {
  // The link-preview images are drawn for the English pages only.
  const english = !page.locale || page.locale === i18n.defaultLanguage;
  const languages =
    translations.length > 1
      ? Object.fromEntries(translations.map((t) => [t.lang, t.url]))
      : undefined;
  return {
    title: page.data.title,
    description: page.data.description,
    alternates: { canonical: page.url, ...(languages ? { languages } : {}) },
    ...(english ? { openGraph: { images: getPageImageUrl(page).url } } : {}),
  };
}
