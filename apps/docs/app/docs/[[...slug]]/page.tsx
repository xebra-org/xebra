import { OpenAPIPage } from "@/components/api-page";
import { LanguageLinks } from "@/components/language-links";
import { getMDXComponents } from "@/components/mdx";
import { pageMetadata } from "@/lib/metadata";
import { getPageMarkdownUrl, gitConfig } from "@/lib/shared";
import { source } from "@/lib/source";
import { pageTranslations } from "@/lib/translations";
import { Callout } from "fumadocs-ui/components/callout";
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from "fumadocs-ui/layouts/docs/page";
import { createRelativeLink } from "fumadocs-ui/mdx";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export default async function Page(props: PageProps<"/docs/[[...slug]]">) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const markdownUrl = getPageMarkdownUrl(page).url;

  if (page.type === "openapi") {
    return (
      <DocsPage full>
        <DocsTitle>{page.data.title}</DocsTitle>
        <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
        <DocsBody>
          <Callout type="warn" title="Requests go to mainnet">
            Building a transfer never sends it. Nothing moves until a wallet signs the steps and
            someone submits them.
          </Callout>
          <OpenAPIPage {...page.data.getOpenAPIPageProps()} />
        </DocsBody>
      </DocsPage>
    );
  }

  const MDX = page.data.body;
  return (
    <DocsPage toc={page.data.toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <LanguageLinks current="en" translations={pageTranslations(page.slugs)} />
      <div className="flex flex-row items-center gap-2 border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownUrl} />
        <ViewOptionsPopover
          markdownUrl={markdownUrl}
          githubUrl={`https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/${gitConfig.branch}/${gitConfig.contentDir}/${encodeURI(page.path)}`}
        />
      </div>
      <DocsBody>
        <MDX components={getMDXComponents({ a: createRelativeLink(source, page) })} />
      </DocsBody>
    </DocsPage>
  );
}

// Every docs page is built ahead of time. An unknown slug answers 404 from the build instead of being
// rendered on demand, which on Vercel failed with a 500 (the on-demand render could not load the
// content the build had).
export const dynamicParams = false;

export async function generateStaticParams() {
  return source.getPages("en").map((page) => ({ slug: page.slugs }));
}

export async function generateMetadata(props: PageProps<"/docs/[[...slug]]">): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();
  return pageMetadata(page, pageTranslations(page.slugs));
}
