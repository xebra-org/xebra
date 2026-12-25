import type { Metadata } from "next";
import { SiteFooter } from "../../components/site/site-footer";
import { ContentHeader } from "../../components/site/site-nav";
import { env } from "../../lib/env";
import { pageMetadata } from "../../lib/site";
import { NearIntentsClient } from "./near-intents-client";

export const metadata: Metadata = pageMetadata({
  title: "USDC into NEAR Intents from Stellar, Arc and more",
  description:
    "Swap USDC on Stellar, Arc and more into anything NEAR Intents delivers. Xebra carries it over Circle's CCTP; you sign on your own chain.",
  path: "/near-intents",
});

export default function NearIntentsPage() {
  return (
    <>
      <ContentHeader current="/near-intents" />
      <NearIntentsClient />
      <SiteFooter wrapperContractId={env.cctpWrapperContractId} contractLabel="Stellar contract" />
    </>
  );
}
