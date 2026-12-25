import {
  CLAIM_ONLY_DOMAINS,
  type DomainForwardConfig,
  EVM_CHAINS,
  EVM_CHAIN_IDS,
  type EnabledRoutes,
  type EvmChainId,
  type EvmPeerId,
  SOLANA_FROM_ARC,
  XEBRA_WRAPPERS,
  evmDestinationsFrom,
  evmSendsToStellar,
  evmSendsToSui,
  evmSources,
  stellarDestinations,
} from "@xebra/sdk/core";
import { RECORDED_STELLAR_CAPS } from "./facts";

/** Sui's CCTP domain. */
const SUI_DOMAIN = 8;

/**
 * The routes the site has a page for, and the facts each page states.
 *
 * A route page is a promise that the bridge sends that way, so the list is the bridge's own: the
 * routes around Arc that this build switches on (`NEXT_PUBLIC_ARC_SENDS_TO`/`_RECEIVES_FROM`), and
 * Stellar's, which are Solana, Arc, and each EVM chain the wrapper has committed. That last part is
 * read from the contract, so a Stellar chain gets its page when its 48-hour proposal is committed
 * and never before.
 */

export type Endpoint = "stellar" | "solana" | "sui" | "aptos" | EvmChainId;

export interface RouteInfo {
  /** `stellar-to-solana`: the page's path segment. */
  slug: string;
  from: Endpoint;
  to: Endpoint;
  /** Through Xebra's Stellar wrapper, Xebra's EVM wrapper, or straight to Circle. */
  via: "stellar-wrapper" | "evm-wrapper" | "circle" | "stellar-relayer" | "sui-relayer" | "claimed";
  /** The most Circle may be paid to deliver, in USDC units (6 decimals). */
  deliveryCapUnits: number;
  /** The same when Circle also opens the recipient's Solana account; null where not offered. */
  deliveryCapNewAccountUnits: number | null;
}

export const ENDPOINT_NAMES: Record<Endpoint, string> = {
  stellar: "Stellar",
  solana: "Solana",
  sui: "Sui",
  aptos: "Aptos",
  ...(Object.fromEntries(EVM_CHAIN_IDS.map((id) => [id, EVM_CHAINS[id].name])) as Record<
    EvmChainId,
    string
  >),
};

export const routeSlug = (from: Endpoint, to: Endpoint) => `${from}-to-${to}`;

/**
 * Offers every route page to search engines. Set to false to go back to the narrower set below, if
 * Google starts dropping pages from its index.
 */
export const INDEX_EVERY_ROUTE: boolean = true;

/** EVM chains whose routes between each other stay offered when not every route is. */
const INDEXED_EVM_PAIRS: ReadonlySet<Endpoint> = new Set<Endpoint>([
  "ethereum",
  "base",
  "arbitrum",
  "optimism",
  "polygon",
  "avalanche",
]);

/**
 * Whether a route's page is offered to search engines. All are, while `INDEX_EVERY_ROUTE` is on.
 * With it off, only the busiest pairs between two EVM chains are, because those pages read almost
 * the same as each other and hundreds of near-copies can count against the whole site. Every page
 * stays online either way, and every route touching Stellar, Sui, Solana, Aptos or Arc is offered.
 */
export function isIndexedRoute(
  { from, to }: Pick<RouteInfo, "from" | "to">,
  everyRoute = INDEX_EVERY_ROUTE,
): boolean {
  if (everyRoute) return true;
  const evmOnly = [from, to].every((end) => end !== "arc" && Object.hasOwn(EVM_CHAINS, end));
  return !evmOnly || (INDEXED_EVM_PAIRS.has(from) && INDEXED_EVM_PAIRS.has(to));
}

/**
 * Whether a route's page is translated once a language is published. Always the narrower set: every
 * route in every language would be thousands of near-copies.
 */
export function isTranslatedRoute(route: Pick<RouteInfo, "from" | "to">): boolean {
  return isIndexedRoute(route, false);
}

/** 7-decimal stroops, as the Stellar wrapper stores amounts, to 6-decimal USDC units. */
const stroopsToUnits = (stroops: bigint) => Number(stroops / 10n);

/** What this build switches on: the flags `offeredRoutes` reads, passed in so it stays testable. */
export interface SiteFlags {
  arcEnabled: boolean;
  stellarSendsTo: readonly EvmPeerId[];
  evmRoutes: EnabledRoutes;
  /** Transfers out of a chain with a pinned wrapper go through it (`NEXT_PUBLIC_ARC_USE_WRAPPER`). */
  useWrapper: boolean;
  /** Stellar may send to Sui (`NEXT_PUBLIC_STELLAR_TO_SUI`). Absent means no. */
  stellarToSui?: boolean;
  /** Where each of these chains may send, from its own switches. Absent means nowhere. */
  suiSendsTo?: readonly Endpoint[];
  solanaSendsTo?: readonly Endpoint[];
  aptosSendsTo?: readonly Endpoint[];
}

/** Every route this build offers, given the Stellar wrapper's committed domains (or null). */
export function offeredRoutes(
  stellarDomains: Map<number, DomainForwardConfig> | null,
  flags: SiteFlags,
): RouteInfo[] {
  const routes: RouteInfo[] = [];

  const committed = stellarDomains ? new Set(stellarDomains.keys()) : null;
  for (const d of stellarDestinations({
    arcEnabled: flags.arcEnabled,
    sendsTo: flags.stellarSendsTo,
    committed,
  })) {
    const live = stellarDomains?.get(d.domain);
    const recorded = RECORDED_STELLAR_CAPS[d.domain];
    if (live && !live.forward) continue;
    const cap = live ? stroopsToUnits(live.maxForwardFee) : recorded?.cap;
    if (cap === undefined) continue;
    const newAccount = live
      ? live.accountCreation
        ? stroopsToUnits(live.maxForwardFeeNewAccount)
        : null
      : (recorded?.newAccount ?? null);
    routes.push({
      slug: routeSlug("stellar", d.id),
      from: "stellar",
      to: d.id,
      via: "stellar-wrapper",
      deliveryCapUnits: cap,
      deliveryCapNewAccountUnits: newAccount,
    });
  }

  // Stellar to Sui: listed once the wrapper has committed Sui, which Circle does not deliver to.
  if (flags.stellarToSui && stellarDomains?.get(SUI_DOMAIN)?.forward === false) {
    routes.push(relayed("stellar", "sui", "sui-relayer"));
  }

  for (const source of evmSources(flags.evmRoutes)) {
    const viaWrapper = flags.useWrapper && Boolean(XEBRA_WRAPPERS[source]);
    for (const to of evmDestinationsFrom(source, flags.evmRoutes)) {
      const toSolana = to === "solana";
      routes.push({
        slug: routeSlug(source, to),
        from: source,
        to,
        // Circle does not deliver to these: the recipient claims, and no wrapper sends there.
        via:
          !toSolana && CLAIM_ONLY_DOMAINS.includes(EVM_CHAINS[to].cctpDomainId)
            ? "claimed"
            : viaWrapper
              ? "evm-wrapper"
              : "circle",
        deliveryCapUnits: toSolana
          ? SOLANA_FROM_ARC.maxForwardFeeUnits
          : EVM_CHAINS[to].maxForwardFeeUnits,
        deliveryCapNewAccountUnits: toSolana ? SOLANA_FROM_ARC.maxForwardFeeNewAccountUnits : null,
      });
    }
    // Into Stellar Circle delivers nothing and is paid nothing; Xebra's relayer completes it.
    if (evmSendsToStellar(source, flags.evmRoutes)) {
      routes.push({
        slug: routeSlug(source, "stellar"),
        from: source,
        to: "stellar",
        via: "stellar-relayer",
        deliveryCapUnits: 0,
        deliveryCapNewAccountUnits: null,
      });
    }
    // Sui is the same: no Circle delivery, and Xebra's Sui relayer submits the mint.
    if (evmSendsToSui(source, flags.evmRoutes)) {
      routes.push({
        slug: routeSlug(source, "sui"),
        from: source,
        to: "sui",
        via: "sui-relayer",
        deliveryCapUnits: 0,
        deliveryCapNewAccountUnits: null,
      });
    }
  }

  // Sui, Solana and Aptos call Circle directly. Into Stellar, Xebra's relayer completes the mint;
  // everywhere else Circle delivers, up to the destination's usual ceiling.
  for (const [from, destinations] of [
    ["sui", flags.suiSendsTo],
    ["solana", flags.solanaSendsTo],
    ["aptos", flags.aptosSendsTo],
  ] as const) {
    for (const to of destinations ?? []) {
      if (to === from || to === "sui" || to === "aptos") continue;
      if (to === "stellar") {
        routes.push(relayed(from, "stellar", "stellar-relayer"));
        continue;
      }
      routes.push({
        slug: routeSlug(from, to),
        from,
        to,
        via: "circle",
        deliveryCapUnits:
          to === "solana" ? SOLANA_FROM_ARC.maxForwardFeeUnits : EVM_CHAINS[to].maxForwardFeeUnits,
        deliveryCapNewAccountUnits:
          to === "solana" ? SOLANA_FROM_ARC.maxForwardFeeNewAccountUnits : null,
      });
    }
  }
  return routes;
}

/** A route Circle does not deliver: Xebra's relayer completes it, and Circle charges nothing. */
function relayed(from: Endpoint, to: Endpoint, via: RouteInfo["via"]): RouteInfo {
  return {
    slug: routeSlug(from, to),
    from,
    to,
    via,
    deliveryCapUnits: 0,
    deliveryCapNewAccountUnits: null,
  };
}

/**
 * Every route that could ever get a page, whatever this build offers: Stellar to Solana, Arc and
 * the EVM chains; Arc to the EVM chains and Solana; the EVM chains to each other, Arc, Solana,
 * Stellar and Sui. Link-preview images are served for all of them, so every route page has one,
 * and a route that switches on later already has its preview.
 */
export function candidateSlugs(): string[] {
  const evm = EVM_CHAIN_IDS.filter((id) => id !== "arc");
  return [
    routeSlug("stellar", "solana"),
    routeSlug("stellar", "arc"),
    ...evm.map((id) => routeSlug("stellar", id)),
    ...evm.map((id) => routeSlug("arc", id)),
    routeSlug("arc", "solana"),
    ...evm.map((id) => routeSlug(id, "arc")),
    ...evm.flatMap((from) => evm.filter((to) => to !== from).map((to) => routeSlug(from, to))),
    ...evm.map((id) => routeSlug(id, "solana")),
    ...EVM_CHAIN_IDS.map((id) => routeSlug(id, "stellar")),
    ...EVM_CHAIN_IDS.map((id) => routeSlug(id, "sui")),
    routeSlug("stellar", "sui"),
    ...(["sui", "solana", "aptos"] as const).flatMap((from) => [
      routeSlug(from, "stellar"),
      ...(from === "solana" ? [] : [routeSlug(from, "solana")]),
      ...EVM_CHAIN_IDS.map((id) => routeSlug(from, id)),
    ]),
  ];
}

/** Parses a slug back into its two ends, or null if it names no candidate route. */
export function parseSlug(slug: string): { from: Endpoint; to: Endpoint } | null {
  if (!candidateSlugs().includes(slug)) return null;
  const [from, to] = slug.split("-to-") as [Endpoint, Endpoint];
  return { from, to };
}
