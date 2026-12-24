import { baseOptions } from "@/lib/layout.shared";
import { source } from "@/lib/source";
import { DocsLayout } from "fumadocs-ui/layouts/docs";

export default async function Layout({ params, children }: LayoutProps<"/[lang]/docs">) {
  const { lang } = await params;
  return (
    // The root layout says `lang="en"`; this marks everything under it as the page's language.
    <div lang={lang} className="contents">
      <DocsLayout tree={source.getPageTree(lang)} {...baseOptions()}>
        {children}
      </DocsLayout>
    </div>
  );
}
