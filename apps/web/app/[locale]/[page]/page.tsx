import { notFound } from "next/navigation";
import {
  LocalizedDocPage,
  localizedMetadata,
} from "../../../components/content/localized-doc-page";
import { localizedDoc, localizedParams } from "../../../lib/seo/localized";

export const dynamicParams = false;

export function generateStaticParams() {
  return localizedParams();
}

type Props = { params: Promise<{ locale: string; page: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale, page } = await params;
  const doc = localizedDoc(locale, page);
  return doc ? localizedMetadata(doc, locale) : {};
}

export default async function Page({ params }: Props) {
  const { locale, page } = await params;
  const doc = localizedDoc(locale, page);
  if (!doc) notFound();
  return <LocalizedDocPage doc={doc} locale={locale} />;
}
