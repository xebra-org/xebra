import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EVM_CHAIN_IDS } from "@xebra/sdk/core";
import { describe, expect, it } from "vitest";
import { type RouteCoinEntry, buildDocs } from "./docs";
import { OG_PAGES } from "./og";
import { offeredRoutes } from "./routes";
import { USDT0_PATH, usdt0Chains } from "./usdt0";

const routes = offeredRoutes(null, {
  arcEnabled: true,
  stellarSendsTo: [],
  evmRoutes: { arcSendsTo: ["base"], arcReceivesFrom: ["base"], evmMesh: ["base", "hyperevm"] },
  useWrapper: false,
  solanaSendsTo: ["stellar", ...EVM_CHAIN_IDS],
});
const coins: RouteCoinEntry[] = [
  { coin: "USDC", from: "base", to: "stellar" },
  { coin: "USDT0", from: "monad", to: "stellar" },
  { coin: "USDT0", from: "ethereum", to: "stellar" },
  { coin: "USDT0", from: "stellar", to: "ethereum" },
];
const find = (list: readonly RouteCoinEntry[] | undefined, path: string) =>
  buildDocs(routes, false, list).find((d) => d.path === path);

describe("the USDT0 page", () => {
  it("lists the chains the API lists, each way, and no other", () => {
    const markdown = find(coins, USDT0_PATH)?.markdown ?? "";
    expect(markdown).toContain("| Ethereum | about 20 minutes | about half an hour |");
    expect(markdown).toContain("| Monad | up to an hour | Not offered |");
    expect(markdown).not.toContain("| Base |");
  });

  it("is not written, or linked, when the API lists no USDT0", () => {
    const docs = buildDocs(routes, false, coins.slice(0, 1));
    expect(docs.some((d) => d.path === USDT0_PATH)).toBe(false);
    for (const d of docs) expect(d.markdown, d.path).not.toContain(`](${USDT0_PATH})`);
  });

  it("stays up on the pinned contracts when the API cannot be read", () => {
    expect(usdt0Chains(undefined).into).toHaveLength(11);
    expect(find(undefined, USDT0_PATH)).toBeDefined();
  });

  it("is linked from the home page, /routes and the footer, with a page file and an image", () => {
    for (const from of ["/", "/routes"]) {
      expect(find(coins, from)?.markdown, from).toContain(`](${USDT0_PATH})`);
    }
    const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
    expect(read("components/site/site-footer.tsx")).toContain(`href: "${USDT0_PATH}"`);
    expect(read(`app${USDT0_PATH}/page.tsx`)).toContain(`<DocPage path="${USDT0_PATH}" />`);
    expect(Object.keys(OG_PAGES)).toContain(USDT0_PATH.slice(1));
  });

  it("names the trustline's issuer and the fee the API prices", () => {
    const doc = find(coins, USDT0_PATH);
    expect(doc?.markdown).toContain("GATISXX6BZ6NC7IKQBY37CJD4SOZL3CYZJWXEDG6JVIY4WBS6KXJHN6Q");
    expect(doc?.markdown).toContain("| 100 USDT0 | 0.02 USDT0 | 99.98 USDT0 |");
    expect(`${doc?.title} · Xebra`.length).toBeLessThanOrEqual(60);
    expect(doc?.description.length).toBeLessThanOrEqual(160);
  });
});

describe("the HyperEVM page", () => {
  const markdown = find(coins, "/usdc-to-hyperevm")?.markdown ?? "";

  it("says the USDC lands on HyperEVM and not in a trading balance", () => {
    expect(markdown).toContain("## HyperEVM or HyperCore?");
    expect(markdown).toContain("0xb88339CB7199b77E23DB6E890353E22632Ba630f");
  });

  it("offers Fast only from the chains that have it", () => {
    expect(markdown).toMatch(/\[Base\]\(\/bridge\/base-to-hyperevm\) \| [^|]+ \| Yes \|/);
    expect(markdown).toMatch(/\[Solana\]\(\/bridge\/solana-to-hyperevm\) \| [^|]+ \| No \|/);
  });
});
