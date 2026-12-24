import type { MetadataRoute } from "next";
import type { Locale } from "../lib/i18n";
import { PUBLISHED_CONTENT_LOCALES } from "../lib/i18n/switch";
import type { Doc } from "../lib/seo/docs";
import { localePath } from "../lib/seo/i18n";
import { getDocs } from "../lib/seo/live";
import { localizedDoc, localizedParams, routeLocales } from "../lib/seo/localized";
import { isIndexedRoute } from "../lib/seo/routes";
import { CONTENT_UPDATED, absoluteUrl } from "../lib/site";

/** Every page offered to search engines. Re-read hourly, as a Stellar route can go live between deploys. */
export const revalidate = 3600;

function alternatesFor(
  path: string,
  locales: readonly string[],
): MetadataRoute.Sitemap[number]["alternates"] | undefined {
  if (locales.length === 0) return undefined;
  const languages: Record<string, string> = {
    en: absoluteUrl(path),
    "x-default": absoluteUrl(path),
  };
  for (const locale of locales) {
    languages[locale] = absoluteUrl(
      locale === "en" ? path : `/${locale}${path.startsWith("/") ? path : `/${path}`}`,
    );
  }
  return { languages };
}

/** Pure builder behind `sitemap()`, so tests can exercise both unpublished and published locales. */
export function buildSitemap(
  docs: readonly Doc[],
  published: readonly Locale[] = PUBLISHED_CONTENT_LOCALES,
): MetadataRoute.Sitemap {
  // Pages with their own screens rather than a written document.
  const screens: MetadataRoute.Sitemap = ["/near-intents", "/sui", "/transfers"].map((path) => ({
    url: absoluteUrl(path),
    lastModified: CONTENT_UPDATED,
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
  const publishedRoutes = routeLocales(published);

  const pageLocalesFor = (doc: Doc): string[] => {
    if (doc.route) return [...publishedRoutes];
    const slug = doc.path.replace(/^\//, "");
    return published.filter((locale) => Boolean(localizedDoc(locale, slug)));
  };

  const written: MetadataRoute.Sitemap = indexed.map((d) => {
    const alternates = alternatesFor(d.path, pageLocalesFor(d));
    return {
      url: absoluteUrl(d.path),
      lastModified: CONTENT_UPDATED,
      changeFrequency: d.section === "routes" ? "weekly" : "monthly",
      priority: d.path === "/" ? 1 : d.section === "routes" ? 0.7 : 0.8,
      ...(alternates ? { alternates } : {}),
    };
  });

  // Translated pages: none until a language is in `PUBLISHED_CONTENT_LOCALES`.
  const translated: MetadataRoute.Sitemap = [
    ...localizedParams(published).map(({ locale, page }) => {
      const enPath = `/${page}`;
      const locales = published.filter((loc) => Boolean(localizedDoc(loc, page)));
      const alternates = alternatesFor(enPath, locales);
      return {
        url: absoluteUrl(`/${locale}/${page}`),
        lastModified: CONTENT_UPDATED,
        changeFrequency: "monthly" as const,
        priority: 0.5,
        ...(alternates ? { alternates } : {}),
      };
    }),
    ...publishedRoutes.flatMap((locale) =>
      indexed.flatMap((d) => {
        if (!d.route) return [];
        const alternates = alternatesFor(d.path, publishedRoutes);
        return [
          {
            url: absoluteUrl(localePath(d.path, locale)),
            lastModified: CONTENT_UPDATED,
            changeFrequency: "monthly" as const,
            priority: 0.5,
            ...(alternates ? { alternates } : {}),
          },
        ];
      }),
    ),
  ];

  return [...written, ...screens, ...legal, ...translated];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return buildSitemap(await getDocs());
}
