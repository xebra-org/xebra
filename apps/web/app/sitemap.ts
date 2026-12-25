import type { MetadataRoute } from "next";
import { HUBS } from "../lib/seo/hub-list";
import { localePath } from "../lib/seo/i18n";
import { getDocs } from "../lib/seo/live";
import { localizedParams, pageLocales, routeLocales } from "../lib/seo/localized";
import { type RouteInfo, isIndexedRoute, isTranslatedRoute } from "../lib/seo/routes";
import { CONTENT_UPDATED, absoluteUrl, languageAlternates } from "../lib/site";

/** A page's entry in each of its languages names all of them. Nothing for an untranslated page. */
function alternates(
  path: string,
  route?: RouteInfo,
): Pick<MetadataRoute.Sitemap[number], "alternates"> {
  const languages = languageAlternates(path, pageLocales(path, route));
  if (!languages) return {};
  const absolute = Object.entries(languages).map(([locale, href]) => [locale, absoluteUrl(href)]);
  return { alternates: { languages: Object.fromEntries(absolute) } };
}

/** Every page offered to search engines. Re-read hourly, as a Stellar route can go live between deploys. */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const docs = await getDocs();
  // Pages with their own screens rather than a written document.
  const screens: MetadataRoute.Sitemap = ["/near-intents", "/sui", "/transfers"].map((path) => ({
    url: absoluteUrl(path),
    // The transfers page changes with every transfer, so no written date is true of it.
    ...(path === "/transfers" ? {} : { lastModified: CONTENT_UPDATED }),
    changeFrequency: "weekly",
    priority: 0.6,
  }));
  // The terms and privacy pages: rarely changed, rarely the page anyone searches for.
  const legal: MetadataRoute.Sitemap = ["/terms", "/privacy"].map((path) => ({
    url: absoluteUrl(path),
    lastModified: "2026-12-14",
    changeFrequency: "yearly",
    priority: 0.2,
  }));
  const indexed = docs.filter((d) => !d.route || isIndexedRoute(d.route));
  const written: MetadataRoute.Sitemap = indexed.map((d) => ({
    url: absoluteUrl(d.path),
    lastModified: CONTENT_UPDATED,
    changeFrequency: d.section === "routes" ? "weekly" : "monthly",
    priority: d.path === "/" ? 1 : d.section === "routes" ? 0.7 : 0.8,
    ...alternates(d.path, d.route),
  }));
  // Translated pages: none until a language is in `PUBLISHED_CONTENT_LOCALES`.
  const translated: MetadataRoute.Sitemap = [
    ...localizedParams().map(({ locale, page }) => ({
      path: `/${locale}/${page}`,
      english: `/${page}`,
      route: undefined,
    })),
    ...routeLocales().flatMap((locale) =>
      indexed.flatMap((d) =>
        (d.route ? isTranslatedRoute(d.route) : HUBS.some((hub) => hub.path === d.path))
          ? [{ path: localePath(d.path, locale), english: d.path, route: d.route }]
          : [],
      ),
    ),
  ].map(({ path, english, route }) => ({
    url: absoluteUrl(path),
    lastModified: CONTENT_UPDATED,
    changeFrequency: "monthly",
    priority: 0.5,
    ...alternates(english, route),
  }));
  return [...written, ...screens, ...legal, ...translated];
}
