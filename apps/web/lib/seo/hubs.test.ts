import {
  ARC_PEERS,
  type DomainForwardConfig,
  EVM_ARC_PEERS,
  EVM_CHAINS,
  EVM_CHAIN_IDS,
} from "@xebra/sdk/core";
import { describe, expect, it } from "vitest";
import { type Doc, buildDocs } from "./docs";
import { HUBS } from "./hub-list";
import { llmsTxt } from "./llms";
import { type SiteFlags, offeredRoutes } from "./routes";

const cfg = (cap: bigint, forward = true): DomainForwardConfig => ({
  forward,
  maxForwardFee: cap,
  accountCreation: false,
  maxForwardFeeNewAccount: 0n,
});

/** The wrapper as it was live on 2026-12-10: Solana, Arc, five EVM chains and Sui. */
const COMMITTED = new Map<number, DomainForwardConfig>([
  [
    5,
    {
      forward: true,
      maxForwardFee: 2_500_000n,
      accountCreation: true,
      maxForwardFeeNewAccount: 4_500_000n,
    },
  ],
  [26, cfg(1_000_000n)],
  ...(["optimism", "arbitrum", "base", "polygon", "monad"] as const).map(
    (id) => [EVM_CHAINS[id].cctpDomainId, cfg(2_500_000n)] as const,
  ),
  [8, cfg(0n, false)],
]);

const LIVE: SiteFlags = {
  arcEnabled: true,
  stellarSendsTo: EVM_ARC_PEERS,
  evmRoutes: {
    arcSendsTo: ARC_PEERS,
    arcReceivesFrom: EVM_ARC_PEERS,
    evmMesh: EVM_ARC_PEERS,
    evmToSolana: EVM_ARC_PEERS,
    evmToStellar: EVM_CHAIN_IDS,
    evmToSui: EVM_CHAIN_IDS,
  },
  useWrapper: false,
  stellarToSui: true,
  suiSendsTo: ["stellar", "solana", ...EVM_CHAIN_IDS],
  solanaSendsTo: ["stellar", ...EVM_CHAIN_IDS],
  aptosSendsTo: ["stellar", "solana", ...EVM_CHAIN_IDS],
};

const routes = offeredRoutes(COMMITTED, LIVE);
const docs = buildDocs(routes, false);

const page = (path: string): Doc => {
  const doc = docs.find((d) => d.path === path);
  if (!doc) throw new Error(`no page at ${path}`);
  return doc;
};

const routeLinks = (doc: Doc) =>
  [...new Set([...doc.markdown.matchAll(/\]\(\/bridge\/([a-z-]+)\)/g)].map((m) => m[1]))].sort();

describe("the four hub pages", () => {
  it("are Stellar and Sui, in and out", () => {
    expect(HUBS.map((h) => h.path)).toEqual([
      "/usdc-to-stellar",
      "/usdc-from-stellar",
      "/usdc-to-sui",
      "/usdc-from-sui",
    ]);
  });

  it("link to exactly the routes on offer for that chain and direction", () => {
    for (const hub of HUBS) {
      const expected = routes
        .filter((r) => r[hub.end] === hub.chain)
        .map((r) => r.slug)
        .sort();
      expect(expected.length, hub.path).toBeGreaterThan(1);
      expect(routeLinks(page(hub.path)), hub.path).toEqual(expected);
    }
  });

  it("follow the contract: a destination it has not committed is not offered from Stellar", () => {
    const markdown = page("/usdc-from-stellar").markdown;
    expect(markdown).toContain("/bridge/stellar-to-base");
    expect(markdown).not.toContain("/bridge/stellar-to-ethereum");
    expect(markdown).not.toContain("Ethereum");
  });

  it("are written within search limits, with a breadcrumb, questions and a Markdown copy", () => {
    for (const hub of HUBS) {
      const d = page(hub.path);
      expect(`${d.title} · Xebra`.length, d.title).toBeLessThanOrEqual(60);
      expect(d.description.length, d.path).toBeGreaterThan(50);
      expect(d.description.length, d.description).toBeLessThanOrEqual(160);
      expect(d.markdownPath).toBe(`${hub.path}.md`);
      expect(d.markdown.startsWith("# ")).toBe(true);
      expect(d.breadcrumb.map((c) => c.path)).toEqual(["/", "/routes", hub.path]);
      expect(d.faq?.length, d.path).toBeGreaterThanOrEqual(3);
      for (const f of d.faq ?? []) expect(d.markdown).toContain(`### ${f.q}`);
    }
    const titles = docs.map((d) => d.title);
    for (const hub of HUBS) {
      expect(titles.filter((t) => t === page(hub.path).title)).toHaveLength(1);
    }
    expect(page("/usdc-from-sui").title).not.toBe("Send USDC from Sui"); // `/sui` has that one.
  });

  it("link only to pages that exist", () => {
    const paths = new Set([...docs.map((d) => d.path), "/sui"]);
    for (const hub of HUBS) {
      for (const [, href] of page(hub.path).markdown.matchAll(/\]\((\/[^)#?]*)[^)]*\)/g)) {
        expect(paths.has(href as string), `${hub.path} links to ${href}`).toBe(true);
      }
    }
  });

  it("are linked from the home page, /routes and every route page they cover", () => {
    for (const hub of HUBS) {
      for (const from of ["/", "/routes"]) {
        expect(page(from).markdown, `${from} to ${hub.path}`).toContain(`](${hub.path})`);
      }
    }
    for (const r of routes) {
      const markdown = page(`/bridge/${r.slug}`).markdown;
      for (const hub of HUBS) {
        expect(markdown.includes(`](${hub.path})`), `${r.slug} to ${hub.path}`).toBe(
          r[hub.end] === hub.chain,
        );
      }
    }
  });

  it("are listed in llms.txt", () => {
    const index = llmsTxt(docs);
    for (const hub of HUBS) expect(index).toContain(`https://xebra.exchange${hub.path}.md`);
  });

  it("are not written, or linked, when no route of their kind is on offer", () => {
    const stellarOnly = buildDocs(
      offeredRoutes(new Map([[26, cfg(1_000_000n)]]), {
        arcEnabled: true,
        stellarSendsTo: [],
        evmRoutes: { arcSendsTo: [], arcReceivesFrom: [] },
        useWrapper: false,
      }),
      false,
    );
    const paths = stellarOnly.map((d) => d.path);
    expect(paths).toContain("/usdc-from-stellar");
    for (const path of ["/usdc-to-stellar", "/usdc-to-sui", "/usdc-from-sui"]) {
      expect(paths).not.toContain(path);
      for (const d of stellarOnly) expect(d.markdown, d.path).not.toContain(`](${path}`);
    }
  });

  it("say how a transfer into Stellar is really finished", () => {
    const d = page("/usdc-to-stellar");
    expect(d.markdown).toContain("## Trustline");
    expect(d.markdown).toContain("GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN");
    // The claim page does not submit on Stellar, so the page must not send anyone there to do it.
    expect(d.markdown).toContain("The claim page does not submit mints on Stellar.");
    expect(d.markdown).not.toContain("](/claim)");
    expect(d.markdown).toContain("https://api.xebra.exchange/v1/transfers/");
    // Fast is not offered into Stellar, so Linea's slow finality is the whole story.
    expect(d.markdown).not.toContain("Fast takes seconds");
  });

  // The only per-chain timing in code is how long Circle takes to sign a burn from an EVM chain.
  // Nothing states a finality time for Stellar, Solana, Sui or Aptos, so the pages claim none.
  it("time Circle's signature, not finality", () => {
    for (const path of ["/usdc-to-stellar", "/usdc-to-sui"]) {
      expect(page(path).markdown, path).toContain("| From | Circle signs after |");
      expect(page(path).markdown, path).not.toContain("is final");
    }
    expect(page("/usdc-to-sui").markdown).toContain(
      "| [Stellar](/bridge/stellar-to-sui) | within a few minutes |",
    );
  });

  it("do not repeat 'per transfer' when stating the limit", () => {
    for (const hub of HUBS) {
      expect(page(hub.path).markdown, hub.path).not.toMatch(/Each transfer is [^.]*per transfer/);
    }
  });

  it("state the fee each way", () => {
    expect(page("/usdc-to-stellar").markdown).toContain("on 100 USDC that is 0.02 USDC");
    expect(page("/usdc-from-stellar").markdown).toContain("| 10,000 USDC | 1.00 USDC |");
    expect(page("/usdc-from-stellar").markdown).toContain("0.45");
    expect(page("/usdc-from-sui").markdown).toContain("a little SUI");
  });
});
