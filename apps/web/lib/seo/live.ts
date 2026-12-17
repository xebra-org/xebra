import { type DomainForwardConfig, XEBRA_WRAPPERS } from "@xebra/sdk/core";
import { cache } from "react";
import { aptosDestinations } from "../aptos/config";
import { getWrapperDomains } from "../cctp-bridge";
import { env } from "../env";
import { solanaSends } from "../solana-source/config";
import { suiEvmDestinations, suiSendsToSolana, suiStellarEnabled } from "../sui-stellar/config";
import { API_URL } from "../site";
import { type Doc, type RouteCoinEntry, buildDocs } from "./docs";
import { type Faq, faqFor } from "./faq";
import { type DocList, docOrFail } from "./lookup";
import { ENDPOINT_NAMES, type Endpoint, type SiteFlags, offeredRoutes } from "./routes";
import { sharedRead } from "./shared-read";

/**
 * The written pages as this deployment serves them: this build's flags, and the Stellar wrapper's
 * destinations read from the contract. Server-only; the builders it feeds are pure.
 */

export const SITE_FLAGS: SiteFlags = {
  arcEnabled: env.arcEnabled,
  stellarSendsTo: env.stellarSendsTo,
  evmRoutes: env.evmRoutes,
  useWrapper: env.arcUseWrapper,
  stellarToSui: env.stellarToSui,
  suiSendsTo: suiStellarEnabled()
    ? [
        "stellar",
        ...suiEvmDestinations().map((c) => c.id),
        ...(suiSendsToSolana() ? (["solana"] as const) : []),
      ]
    : [],
  solanaSendsTo: [
    ...(solanaSends().stellar ? (["stellar"] as const) : []),
    ...solanaSends().evm.map((c) => c.id),
  ],
  aptosSendsTo: aptosDestinations(),
};

/** Whether transfers out of Arc go through Xebra's contract (and pay its fee) in this build. */
export const ARC_VIA_WRAPPER = env.arcUseWrapper && Boolean(XEBRA_WRAPPERS.arc);

const readWrapper = sharedRead(() =>
  getWrapperDomains({
    wrapperContractId: env.cctpWrapperContractId,
    sorobanRpcUrl: env.sorobanRpcUrl,
    networkPassphrase: env.stellarNetworkPassphrase,
  }),
);

/**
 * The Stellar wrapper's committed destinations and their caps. Null when the contract could not be
 * read: the pages then offer only Solana and Arc, whose caps are on record.
 */
export async function readStellarDomains(): Promise<Map<number, DomainForwardConfig> | null> {
  if (!env.cctpWrapperContractId) return null;
  return readWrapper();
}

interface ApiRouteRow {
  from?: string;
  to?: string;
  coins?: readonly string[];
}

function isEndpoint(value: unknown): value is Endpoint {
  return typeof value === "string" && Object.hasOwn(ENDPOINT_NAMES, value);
}

const readApiRouteCoins = sharedRead(async (): Promise<RouteCoinEntry[]> => {
  const res = await fetch(`${API_URL}/v1/routes`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(4_000),
  });
  if (!res.ok) throw new Error(`/v1/routes returned ${res.status}`);
  const data = (await res.json()) as { routes?: ApiRouteRow[] } | ApiRouteRow[];
  const rows = Array.isArray(data) ? data : (data.routes ?? []);
  const entries: RouteCoinEntry[] = [];
  for (const row of rows) {
    if (!isEndpoint(row.from) || !isEndpoint(row.to)) continue;
    const coins = Array.isArray(row.coins) && row.coins.length > 0 ? row.coins : ["USDC"];
    for (const coin of coins) {
      if (typeof coin === "string" && coin.trim()) {
        entries.push({ coin: coin.trim(), from: row.from, to: row.to });
      }
    }
  }
  return entries;
});

/** Cached per render pass so a page, its metadata and its JSON-LD read the contract once. */
const listDocs = cache(async (): Promise<DocList> => {
  const [domains, routeCoins] = await Promise.all([readStellarDomains(), readApiRouteCoins()]);
  return {
    docs: buildDocs(offeredRoutes(domains, SITE_FLAGS), ARC_VIA_WRAPPER, routeCoins ?? undefined),
    complete: domains !== null || !env.cctpWrapperContractId,
  };
});

/** Every page. */
export async function getDocs(): Promise<Doc[]> {
  return (await listDocs()).docs;
}

/** One page, for a route that answers 404 when there is none (see `docOrFail`). */
export async function findDoc(wanted: (doc: Doc) => boolean): Promise<Doc | undefined> {
  return docOrFail(await listDocs(), wanted);
}

export async function getDoc(path: string): Promise<Doc | undefined> {
  return (await getDocs()).find((d) => d.path === path);
}

export function siteFaq(): Faq[] {
  return faqFor(ARC_VIA_WRAPPER);
}
