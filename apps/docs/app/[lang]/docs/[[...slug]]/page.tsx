import { LanguageLinks } from "@/components/language-links";
import { getMDXComponents } from "@/components/mdx";
import { pageMetadata } from "@/lib/metadata";
import { source } from "@/lib/source";
import { pageTranslations, translatedParams } from "@/lib/translations";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export default async function Page(props: PageProps<"/[lang]/docs/[[...slug]]">) {
  const { lang, slug } = await props.params;
  const page = source.getPage(slug, lang);
  // The API reference is English only; this also narrows the page to an MDX one.
  if (!page || page.type === "openapi") notFound();

  const MDX = page.data.body;
  return (
    <DocsPage toc={page.data.toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <LanguageLinks current={lang} translations={pageTranslations(page.slugs)} />
      <DocsBody>
        <MDX components={getMDXComponents()} />
      </DocsBody>
    </DocsPage>
  );
}

export const dynamicParams = false;

export function generateStaticParams() {
  return translatedParams();
}

export async function generateMetadata(
  props: PageProps<"/[lang]/docs/[[...slug]]">,
): Promise<Metadata> {
  const { lang, slug } = await props.params;
  const page = source.getPage(slug, lang);
  if (!page) notFound();
  return pageMetadata(page, pageTranslations(page.slugs));
}
