import { HomeClient } from "../components/bridge/home-client";
import { RecentTransfers } from "../components/bridge/recent-transfers";
import { HomeSections } from "../components/content/home-sections";
import { latestTransfers } from "../lib/send-format";
import { JsonLd, faqLd, webApplicationLd } from "../lib/seo/json-ld";
import { getDoc, getDocs, siteFaq } from "../lib/seo/live";
import { readRecordJson } from "../lib/server/transfers-store";
import { pageMetadata } from "../lib/site";
import { recordResultFrom } from "../lib/transfers-record";

/**
 * The bridge, with what a newcomer (or a search engine) needs to know rendered below it on the
 * server: how it works, which routes are live, and the questions people ask first.
 */
export const revalidate = 3600;

/** The questions shown on the home page; all of them are on /faq. */
const HOME_FAQ = siteFaq().slice(0, 5);

export async function generateMetadata() {
  const doc = await getDoc("/");
  return pageMetadata({
    description: doc?.description ?? "",
    path: "/",
    image: "/og/home",
    markdownPath: "/index.md",
  });
}

export default async function HomePage() {
  const routes = (await getDocs()).flatMap((d) => (d.route ? [d.route] : []));
  // The public record of real transfers; nothing shows if it cannot be read.
  const record = recordResultFrom(await readRecordJson().catch(() => null));
  const recent = record.ok ? latestTransfers(record.record.transfers, 4) : [];
  return (
    <>
      <HomeClient>
        <div className="xs">
          <RecentTransfers rows={recent} />
        </div>
        <HomeSections routes={routes} faq={HOME_FAQ} />
      </HomeClient>
      <JsonLd data={[webApplicationLd(), faqLd(HOME_FAQ)]} />
    </>
  );
}
