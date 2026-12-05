import type { MetadataRoute } from "next";
import { getDocs } from "../lib/seo/live";
import { CONTENT_UPDATED, absoluteUrl } from "../lib/site";

/** Every written page and route page. Re-read hourly, as a Stellar route can go live between deploys. */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const docs = await getDocs();
  // Pages with their own screens rather than a written document.
  const screens: MetadataRoute.Sitemap = ["/sui", "/transfers"].map((path) => ({
    url: absoluteUrl(path),
    lastModified: CONTENT_UPDATED,
    changeFrequency: "weekly",
    priority: 0.6,
  }));
  const written: MetadataRoute.Sitemap = docs.map((d) => ({
    url: absoluteUrl(d.path),
    lastModified: CONTENT_UPDATED,
    changeFrequency: d.section === "routes" ? "weekly" : "monthly",
    priority: d.path === "/" ? 1 : d.section === "routes" ? 0.7 : 0.8,
  }));
  return [...written, ...screens];
}
