import { notFound } from "next/navigation";
import {
  LocalizedDocPage,
  localizedMetadata,
} from "../../../../components/content/localized-doc-page";
import { type SeoLocale, renderLocalizedRoute } from "../../../../lib/seo/i18n";
import { findDoc, getDocs } from "../../../../lib/seo/live";
import { routeLocales } from "../../../../lib/seo/localized";
import { isTranslatedRoute } from "../../../../lib/seo/routes";

export const dynamicParams = false;

/** The indexed routes, in each published language. Nothing is read while none is published. */
export async function generateStaticParams() {
  const locales = routeLocales();
  if (locales.length === 0) return [];
  const routes = (await getDocs()).flatMap((d) =>
    d.route && isTranslatedRoute(d.route) ? [d.route.slug] : [],
  );
  return locales.flatMap((locale) => routes.map((route) => ({ locale, route })));
}

type Props = { params: Promise<{ locale: string; route: string }> };

async function load({ params }: Props) {
  const { locale, route } = await params;
  if (!routeLocales().includes(locale as SeoLocale)) return null;
  const found = await findDoc((d) => d.path === `/bridge/${route}`);
  if (!found?.route) return null;
  const doc = renderLocalizedRoute(found.route, locale as SeoLocale);
  // `localizedMetadata` adds the locale prefix itself.
  return { locale, route: found.route, doc: { ...doc, path: found.path } };
}

export async function generateMetadata(props: Props) {
  const page = await load(props);
  return page ? localizedMetadata(page.doc, page.locale, page.route) : {};
}

export default async function Page(props: Props) {
  const page = await load(props);
  if (!page) notFound();
  return <LocalizedDocPage doc={page.doc} locale={page.locale} />;
}
