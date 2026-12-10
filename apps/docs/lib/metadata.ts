import { getPageImageUrl } from "./shared";
import type { Metadata } from "next";

/**
 * A docs page's metadata. The canonical address is stated on every page: without it Search Console
 * took the docs home for a duplicate of another address. `metadataBase` (app/layout.tsx) makes the
 * path absolute.
 */
export function pageMetadata(page: {
  url: string;
  slugs: string[];
  locale?: string;
  data: { title?: string; description?: string };
}): Metadata {
  return {
    title: page.data.title,
    description: page.data.description,
    alternates: { canonical: page.url },
    openGraph: { images: getPageImageUrl(page).url },
  };
}
