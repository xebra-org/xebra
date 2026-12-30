import { EVM_CHAINS, OFT_DEPLOYMENTS, flatFeeFor, isEvmChainId } from "@xebra/sdk/core";
import { layerZeroWindow } from "../layerzero-window";
import { STELLAR_USDT0 } from "../stellar-can-hold";
import type { Doc, RouteCoinEntry } from "./docs";
import { usdc } from "./facts";
import type { Faq } from "./faq";
import { ENDPOINT_NAMES, type Endpoint } from "./routes";
import { list, md } from "./text";

/**
 * The page about USDT0 between Stellar and other chains. USDT0 goes over LayerZero, not Circle, so
 * it is not one of the USDC hubs: its chains come from the coins `/v1/routes` lists.
 */

export const USDT0_PATH = "/usdt0-stellar";
export const USDT0_LABEL = "USDT0 on Stellar";

const { code, issuer } = STELLAR_USDT0.mainnet;
const ASSET_URL = `https://stellar.expert/explorer/public/asset/${code}-${issuer}`;

/** The best-known chains first; the rest as they come. */
const FIRST: Endpoint[] = ["ethereum", "arbitrum", "polygon", "optimism", "monad"];
const ordered = (ids: Endpoint[]) => {
  const rank = (id: Endpoint) => FIRST.indexOf(id) + 1 || FIRST.length + 1;
  return [...new Set(ids)].sort((a, b) => rank(a) - rank(b));
};

/**
 * The chains USDT0 moves to and from Stellar on. When the API could not be read (`undefined`), the
 * SDK's pinned contracts answer instead: an unread list is not an empty one, and a page that
 * vanished with each API hiccup would be dropped from search.
 */
export function usdt0Chains(routeCoins?: readonly RouteCoinEntry[]): {
  into: Endpoint[];
  out: Endpoint[];
} {
  if (!routeCoins) {
    const pinned = Object.keys(OFT_DEPLOYMENTS.USDT0).filter(isEvmChainId);
    return { into: ordered(pinned), out: ordered(pinned) };
  }
  const mine = routeCoins.filter((e) => e.coin === "USDT0");
  return {
    into: ordered(mine.filter((e) => e.to === "stellar").map((e) => e.from)),
    out: ordered(mine.filter((e) => e.from === "stellar").map((e) => e.to)),
  };
}

/** Whether the page exists, for the pages that link to it. */
export function hasUsdt0(routeCoins?: readonly RouteCoinEntry[]): boolean {
  const { into, out } = usdt0Chains(routeCoins);
  return into.length > 0 && out.length > 0;
}

const units = (amount: number) => BigInt(amount) * 1_000_000n;
const fee = (amount: number) => flatFeeFor(EVM_CHAINS.base.cctpDomainId, units(amount));
const gasOf = (id: Endpoint) =>
  isEvmChainId(id) ? EVM_CHAINS[id].nativeCurrency.symbol : ENDPOINT_NAMES[id];

export function usdt0Docs(routeCoins?: readonly RouteCoinEntry[]): Doc[] {
  if (!hasUsdt0(routeCoins)) return [];
  const { into, out } = usdt0Chains(routeCoins);
  const chains = ordered([...into, ...out]);
  const faq: Faq[] = [
    {
      q: "Is USDT0 the same as USDT?",
      a: `USDT0 is the version of Tether's USDT that moves between chains over LayerZero.${into.includes("ethereum") ? " On Ethereum you send ordinary USDT, and it arrives on Stellar as USDT0." : ""}`,
    },
    {
      q: "Why was my send to Stellar refused?",
      a: "Usually because the receiving account has no USDT0 trustline. Xebra checks before you sign, so nothing has left your wallet. Add the trustline, then send again.",
    },
    {
      q: "Can I turn USDT0 into USDC with this?",
      a: "No. There is no swap: the coin you send is the coin that arrives. A USDC trustline does not let an account receive USDT0 either, as they are different assets.",
    },
    {
      q: "Does Xebra hold my USDT0?",
      a: "No. USDT0's own contracts move it over LayerZero, and your wallet signs each step. No Xebra contract touches it.",
    },
  ];
  return [
    {
      path: USDT0_PATH,
      markdownPath: md(USDT0_PATH),
      title: "Bridge USDT0 to Stellar and back over LayerZero",
      description:
        "Send USDT0 to a Stellar account or out of one: the trustline you need, the chains you can use, the fees, how long it takes and what to do if it stalls.",
      section: "docs",
      breadcrumb: [
        { name: "Xebra", path: "/" },
        { name: "Routes", path: "/routes" },
        { name: USDT0_LABEL, path: USDT0_PATH },
      ],
      faq,
      markdown: `# Bridge USDT0 to and from Stellar

Move USDT0 between Stellar and ${list(chains.map((id) => ENDPOINT_NAMES[id]))}. It travels over LayerZero, through the contracts USDT0's issuer runs. The coin you send is the coin that arrives.

## Before you send to Stellar

The receiving Stellar account must exist and hold a USDT0 trustline. Without one the account cannot hold the coin, and Xebra refuses the send before you sign.

- In the receiving wallet, add the asset \`${code}\` from the issuer \`${issuer}\` ([see it on Stellar Expert](${ASSET_URL})).
- Check the issuer, not only the name. Anyone can create a Stellar asset called USDT0.
- Keep a little spare XLM in the account: Stellar sets aside 0.5 XLM for each trustline.

## Chains and times

| Chain | Into Stellar | Out of Stellar |
|---|---|---|
${chains
  .map(
    (id) =>
      `| ${ENDPOINT_NAMES[id]} | ${into.includes(id) ? layerZeroWindow(id, "stellar") : "Not offered"} | ${out.includes(id) ? layerZeroWindow("stellar", id) : "Not offered"} |`,
  )
  .join("\n")}

Times are what we measured on 21 December 2026. "Up to an hour" means we have not measured that chain, so allow for the longer wait. USDT0 is slower than USDC because LayerZero checks each message on the way.

## What it costs

- **Xebra's fee:** 0.01 USDT0 plus 0.01% of the amount, taken out of what you send.
- **LayerZero's fee:** paid on top, in the gas coin of the chain you send from: XLM from Stellar, ${gasOf(into[0] as Endpoint)} from ${ENDPOINT_NAMES[into[0] as Endpoint]}. It moves with gas prices, and the bridge shows it before you sign.

| You send | Xebra takes | They get |
|---|---|---|
${[10, 100, 1_000]
  .map(
    (n) =>
      `| ${n.toLocaleString("en-US")} USDT0 | ${usdc(Number(fee(n)))} USDT0 | ${usdc(Number(units(n) - fee(n)))} USDT0 |`,
  )
  .join("\n")}

## Send USDT0 to Stellar

1. Open [the bridge](/#bridge). Choose the chain you send from, then Stellar.
2. Press the coin beside the amount and choose USDT0.
3. Enter the amount and the receiver's Stellar address (G…).
4. Connect an EVM wallet such as MetaMask or Rabby, and check the review screen.
5. Sign the send, then Xebra's fee.${into.includes("ethereum") ? " From Ethereum, your wallet asks you to approve the amount first." : ""}

## Send USDT0 from Stellar

1. Open [the bridge](/#bridge). Choose Stellar, then the chain you send to.
2. Press the coin beside the amount and choose USDT0.
3. Enter the amount and the receiver's address (0x…).
4. Connect a Stellar wallet that holds the USDT0 and some XLM for LayerZero's fee.
5. Sign twice: the send, then Xebra's fee.

## If it does not arrive

Your coins are not lost. The bridge links each send to LayerZero Scan, which shows where it is. If a delivery fails, the receiver or anyone else can retry it from there.

## Questions

${faq.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

## Related

- [Fees](/fees)
- [Every route](/routes)
`,
    },
  ];
}
