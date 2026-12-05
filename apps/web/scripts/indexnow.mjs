/**
 * Tells IndexNow (Bing, and the assistants that search through it, plus Yandex and others) that
 * the site's pages changed: every address in the live sitemap. Run after a production deploy:
 *
 *   node apps/web/scripts/indexnow.mjs
 *
 * The key is public by design; `public/<key>.txt` proves the site is ours.
 */
const SITE = "https://xebra.exchange";
const KEY = "3c2b8c12ccc02c9a6e0ed6f91bc67031";

const sitemap = await (await fetch(`${SITE}/sitemap.xml`)).text();
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (urlList.length === 0) throw new Error("the sitemap lists no pages");
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({
    host: new URL(SITE).host,
    key: KEY,
    keyLocation: `${SITE}/${KEY}.txt`,
    urlList,
  }),
});
console.log(`IndexNow: ${res.status} for ${urlList.length} pages`);
if (!res.ok) process.exit(1);
