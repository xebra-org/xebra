import { notFound } from "next/navigation";
import {
  LocalizedDocPage,
  localizedMetadata,
} from "../../../components/content/localized-doc-page";
import { HUBS } from "../../../lib/seo/hub-list";
import { getDocs } from "../../../lib/seo/live";
import {
  type LocalizedDoc,
  localizedDoc,
  localizedHub,
  localizedParams,
  routeLocales,
} from "../../../lib/seo/localized";

export const dynamicParams = false;

// Read again hourly: a hub page lists the routes on offer.
export const revalidate = 3600;

const routesOnOffer = async () => (await getDocs()).flatMap((d) => (d.route ? [d.route] : []));

/** The written pages and chain hubs, in each published language. */
export async function generateStaticParams() {
  const locales = routeLocales();
  if (locales.length === 0) return localizedParams();
  const routes = await routesOnOffer();
  const hubs = locales.flatMap((locale) =>
    HUBS.flatMap((hub) => {
      const page = hub.path.slice(1);
      return localizedHub(locale, page, routes) ? [{ locale, page }] : [];
    }),
  );
  return [...localizedParams(), ...hubs];
}

type Props = { params: Promise<{ locale: string; page: string }> };

async function load({ params }: Props): Promise<{ locale: string; doc: LocalizedDoc } | null> {
  const { locale, page } = await params;
  let doc = localizedDoc(locale, page);
  if (!doc && HUBS.some((hub) => hub.path === `/${page}`)) {
    doc = localizedHub(locale, page, await routesOnOffer());
  }
  return doc ? { locale, doc } : null;
}

export async function generateMetadata(props: Props) {
  const found = await load(props);
  return found ? localizedMetadata(found.doc, found.locale) : {};
}

export default async function Page(props: Props) {
  const found = await load(props);
  if (!found) notFound();
  return <LocalizedDocPage doc={found.doc} locale={found.locale} />;
}
