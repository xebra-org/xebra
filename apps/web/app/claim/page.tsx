import { Suspense } from "react";
import { docMetadata } from "../../components/content/doc-page";
import { SiteFooter } from "../../components/site/site-footer";
import { env } from "../../lib/env";
import { type MessageKey, t } from "../../lib/i18n";
import { JsonLd, breadcrumbLd } from "../../lib/seo/json-ld";
import { getDoc } from "../../lib/seo/live";
import { ClaimClient } from "./claim-client";

const HOW_STEPS: MessageKey[] = ["claim.how.step1", "claim.how.step2", "claim.how.step3"];

/**
 * `/claim`, finishing a transfer whose delivery failed. The form is a client component (it reads the
 * hash from the query string); the page around it is server-rendered, so the explanation is in the
 * HTML for search engines and assistants, and for anyone whose script has not loaded yet.
 */
export function generateMetadata() {
  return docMetadata("/claim");
}

export default async function ClaimPage() {
  const doc = await getDoc("/claim");
  return (
    <>
      <Suspense fallback={<ClaimIntro />}>
        <ClaimClient />
      </Suspense>
      <section
        aria-labelledby="claim-how"
        className="mx-auto w-full max-w-lg px-5 pb-4 text-[0.8125rem] leading-relaxed text-bone/45"
      >
        <h2 id="claim-how" className="text-sm font-semibold text-bone/80">
          {t("claim.how.heading")}
        </h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 marker:text-bone/30">
          {HOW_STEPS.map((step) => (
            <li key={step}>{t(step)}</li>
          ))}
        </ol>
        <p className="mt-3">{t("claim.how.solanaNote")}</p>
      </section>
      <SiteFooter
        wrapperContractId={env.cctpWrapperContractId}
        contractLabel={t("claim.stellarContract")}
      />
      {doc && <JsonLd data={breadcrumbLd(doc)} />}
    </>
  );
}

/** What the server sends before the form's script runs: the same heading and introduction. */
function ClaimIntro() {
  return (
    <main
      id="content"
      className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-16 sm:px-5 sm:py-24"
    >
      <header className="px-1">
        <h1 className="text-2xl font-semibold tracking-tight text-bone [text-wrap:balance]">
          {t("claim.title")}
        </h1>
        <p className="mt-3 text-[0.8125rem] leading-relaxed text-bone/50">
          {t("claim.intro")}
        </p>
      </header>
    </main>
  );
}
