import type { Metadata } from "next";
import { env } from "../../lib/env";
import { PUBLISHED_CONTENT_LOCALES } from "../../lib/i18n/switch";
import { JsonLd, articleLd, faqLd } from "../../lib/seo/json-ld";
import { type LocalizedDoc, localizedDoc, routeLocales } from "../../lib/seo/localized";
import { renderMarkdown } from "../../lib/seo/markdown";
import { CONTENT_UPDATED, pageMetadata } from "../../lib/site";
import { SiteFooter } from "../site/site-footer";
import { ContentHeader } from "../site/site-nav";

export function localizedMetadata(doc: LocalizedDoc, locale: string): Metadata {
  const { title, description, path } = doc;
  const published = path.startsWith("/bridge/")
    ? routeLocales()
    : PUBLISHED_CONTENT_LOCALES.filter((loc) =>
        Boolean(localizedDoc(loc, path.replace(/^\//, ""))),
      );
  const translatedLocales = ["en", ...new Set([...published, locale])];
  return pageMetadata({ title, description, path, locale, translatedLocales });
}

/** A translated written page, in the same frame as the English one. */
export function LocalizedDocPage({ doc, locale }: { doc: LocalizedDoc; locale: string }) {
  return (
    // The root layout says `lang="en"`; this marks everything under it as the page's language.
    <div lang={locale} className="contents">
      <ContentHeader />
      <main id="content" className="mx-auto w-full max-w-2xl px-4 pt-14 sm:px-5 sm:pt-20">
        <article
          className="prose-x mt-8"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: our own Markdown (lib/seo/locales), rendered at build time.
          dangerouslySetInnerHTML={{ __html: renderMarkdown(doc.markdown) }}
        />
      </main>
      <SiteFooter
        wrapperContractId={env.cctpWrapperContractId}
        contractLabel="Stellar contract"
        wide
      />
      <JsonLd
        data={[
          articleLd(doc, CONTENT_UPDATED, locale),
          ...(doc.faq ? [faqLd(doc.faq, locale)] : []),
        ]}
      />
    </div>
  );
}
