import type { Locale } from "../i18n";
import { PUBLISHED_CONTENT_LOCALES } from "../i18n/switch";
import type { Faq } from "./faq";
import { SEO_LOCALES, type SeoLocale } from "./i18n";
import { esFaq, esPages } from "./locales/es";
import { frFaq, frPages } from "./locales/fr";
import { ptBrFaq, ptBrPages } from "./locales/pt-BR";

/** The written pages that have a translation, by their English path segment. */
export const LOCALIZED_PAGES = ["faq", "fees", "how-it-works", "security"] as const;
export type LocalizedPage = (typeof LOCALIZED_PAGES)[number];

interface Content {
  faqTitle: string;
  faq: Faq[];
  pages: typeof esPages | typeof ptBrPages | typeof frPages;
}

const CONTENT: Partial<Record<Locale, Content>> = {
  es: { faqTitle: "Preguntas frecuentes", faq: esFaq, pages: esPages },
  "pt-BR": { faqTitle: "Perguntas frequentes", faq: ptBrFaq, pages: ptBrPages },
  fr: { faqTitle: "Questions fréquentes", faq: frFaq, pages: frPages },
};

export interface LocalizedDoc {
  /** The English path; the page is served under `/<locale>`. */
  path: string;
  title: string;
  description: string;
  markdown: string;
  faq?: Faq[];
}

export function localizedDoc(locale: string, page: string): LocalizedDoc | undefined {
  const content = CONTENT[locale as Locale];
  if (!content || !(LOCALIZED_PAGES as readonly string[]).includes(page)) return undefined;
  const path = `/${page}`;
  if (page === "faq") {
    const { faq, faqTitle: title } = content;
    const markdown = `# ${title}\n\n${faq.map((f) => `## ${f.q}\n\n${f.a}`).join("\n\n")}\n`;
    return { path, title, description: faq[0]?.q ?? title, markdown, faq };
  }
  const key = page === "how-it-works" ? "howItWorks" : (page as "fees" | "security");
  const { title, description, markdown } = content.pages[key];
  return { path, title, description, markdown };
}

/** Every translated page to build. None while no language is published. */
export function localizedParams(published: readonly Locale[] = PUBLISHED_CONTENT_LOCALES) {
  return published
    .filter((locale) => CONTENT[locale])
    .flatMap((locale) => LOCALIZED_PAGES.map((page) => ({ locale, page })));
}

/** The languages the route pages can be built in, out of the published ones. */
export function routeLocales(
  published: readonly Locale[] = PUBLISHED_CONTENT_LOCALES,
): SeoLocale[] {
  return SEO_LOCALES.filter((locale) => locale !== "en" && published.includes(locale));
}
