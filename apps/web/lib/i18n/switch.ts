import { DEFAULT_LOCALE, type Locale, SUPPORTED_LOCALES, localeHref } from "./index";

/**
 * The languages whose pages are actually served. The switcher offers only these, so it never links
 * to a 404. Add a locale here in the change that publishes its routes; with English alone there is
 * nothing to switch to and the switcher renders nothing.
 */
export const PUBLISHED_LOCALES: readonly Locale[] = [DEFAULT_LOCALE];

/**
 * The languages whose written pages (FAQ, fees, how it works, security, route pages) are served. Kept
 * apart from `PUBLISHED_LOCALES`, which also needs every screen translated. Add a language once a
 * native speaker has reviewed its text (docs/i18n/glossary.md).
 */
export const PUBLISHED_CONTENT_LOCALES: readonly Locale[] = [];

/** Each language written in itself, so its readers can find it from any page. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  es: "Español",
  "pt-BR": "Português",
  fr: "Français",
  ru: "Русский",
};

/** Where the choice is kept, in this browser only. */
export const LOCALE_KEY = "xebra-locale";

/** Splits "/es/fees" into the locale and the English path. */
export function splitLocale(pathname: string): { locale: Locale; path: string } {
  const first = pathname.split("/")[1];
  const locale = SUPPORTED_LOCALES.find((l) => l !== DEFAULT_LOCALE && l === first);
  if (!locale) return { locale: DEFAULT_LOCALE, path: pathname || "/" };
  return { locale, path: pathname.slice(locale.length + 1) || "/" };
}

/** The same page in another language. A locale's home is "/es", with no trailing slash. */
export function switchHref(pathname: string, to: Locale): string {
  const { path } = splitLocale(pathname);
  const href = localeHref(path, to);
  return path === "/" && to !== DEFAULT_LOCALE ? href.slice(0, -1) : href;
}

/**
 * The language to point out, never to redirect to: the remembered choice, else the first of the
 * browser's languages that is published. Nothing when that is the page's own language.
 */
export function suggestLocale(
  remembered: string | null,
  browser: readonly string[],
  current: Locale,
  published: readonly Locale[],
): Locale | null {
  const wanted =
    published.find((l) => l === remembered) ??
    browser
      .map((tag) => {
        const language = tag.toLowerCase().split("-")[0];
        return published.find((l) => l.toLowerCase().split("-")[0] === language);
      })
      .find((l) => l !== undefined);
  return wanted && wanted !== current ? wanted : null;
}
