import { EVM_CHAINS, flatFeeFor, isEvmChainId } from "@xebra/sdk/core";
import { API_URL } from "../site";
import type { Doc } from "./docs";
import { FEES, usdc } from "./facts";
import type { Faq } from "./faq";
import { type Hub, hubsWith } from "./hub-list";
import { ENDPOINT_NAMES, type Endpoint, type RouteInfo } from "./routes";
import { list, md } from "./text";

/**
 * What the hub pages say. The chains come from the routes on offer, so a chain appears when its
 * route does. Everything else states what the code does today; change the words with the code.
 */

/** Circle's USDC issuer on Stellar mainnet. */
const STELLAR_ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const STELLAR_ASSET_URL = `https://stellar.expert/explorer/public/asset/USDC-${STELLAR_ISSUER}`;
const STELLAR_RESERVE_URL =
  "https://developers.stellar.org/docs/learn/fundamentals/lumens#minimum-balance";
/** Circle's USDC coin type on Sui mainnet, the only one the bridge burns or mints. */
const SUI_USDC_TYPE =
  "0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC";
/** The least a relayed burn from a chain other than Sui may be, with Xebra's fee on top. */
const RELAYED_MIN_USDC = "1.02";

/** Chains named first, in titles and sentences, when they are on offer. */
const WELL_KNOWN: Endpoint[] = [
  "ethereum",
  "base",
  "arbitrum",
  "stellar",
  "solana",
  "optimism",
  "polygon",
  "sui",
  "monad",
];

/** `ids`, the well-known first, the rest as they came. */
function ordered(ids: Endpoint[]): Endpoint[] {
  const rank = (id: Endpoint) => WELL_KNOWN.indexOf(id) + 1 || WELL_KNOWN.length + 1;
  return [...ids].sort((a, b) => rank(a) - rank(b));
}

/** "Ethereum, Base, Arbitrum and 25 more chains". */
function some(ids: Endpoint[]): string {
  const names = ids.map((id) => ENDPOINT_NAMES[id]);
  return names.length <= 4
    ? list(names)
    : `${names.slice(0, 3).join(", ")} and ${names.length - 3} more chains`;
}

/** The two best-known names, for a title short enough for search results. */
function headline(ids: Endpoint[]): string {
  const names = ids.slice(0, 2).map((id) => ENDPOINT_NAMES[id]);
  return ids.length > 2 ? `${names.join(", ")} and more` : list(names);
}

/**
 * How long until Circle signs a burn: its figure per EVM chain, and what the Stellar form says for
 * the rest. Fast is not offered into Stellar or Sui, so it is left out.
 */
function signedAfter(from: Endpoint): string {
  return isEvmChainId(from)
    ? EVM_CHAINS[from].standardEta.replace(/; Fast .*$/, "")
    : "within a few minutes";
}

/** Xebra's flat fee on 100 USDC, the same into Stellar and into Sui. */
function flatExample(domain: number): string {
  const amount = 100_000_000n;
  const fee = flatFeeFor(domain, amount);
  return `on 100 USDC that is ${usdc(Number(fee))} USDC, and ${usdc(Number(amount - fee))} arrives`;
}

const flatRule = "0.01 USDC plus 0.01% of the amount";
const wrapperRule = `${FEES.bps / 100}% of the amount, at least ${FEES.minFeeUsdc} USDC`;
const stellarLimits = `${FEES.minTransferUsdc} to ${FEES.stellarMaxTransferUsdc} USDC per transfer (as of ${FEES.asOf})`;

const routeLink = (r: RouteInfo, end: "from" | "to") =>
  `[${ENDPOINT_NAMES[r[end]]}](/bridge/${r.slug})`;

const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => "---"), ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n");

const questions = (faq: Faq[]) => faq.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n");

const bullets = (items: Array<string | false>) =>
  items
    .filter(Boolean)
    .map((item) => `- ${item}`)
    .join("\n");

interface Written {
  title: string;
  description: string;
  faq: Faq[];
  body: string;
}

/** The routes of one hub, well-known chains first, and what is at their other end. */
function ends(hub: Hub, routes: RouteInfo[]) {
  const other = hub.end === "to" ? "from" : "to";
  const mine = routes.filter((r) => r[hub.end] === hub.chain);
  const ids = ordered(mine.map((r) => r[other]));
  return {
    ids,
    routes: ids.map((id) => mine.find((r) => r[other] === id) as RouteInfo),
    has: (id: Endpoint) => ids.includes(id),
    evm: ids.filter((id) => isEvmChainId(id)),
  };
}

type Ends = ReturnType<typeof ends>;

function toStellar({ ids, routes, has, evm }: Ends): Written {
  const faq: Faq[] = [
    {
      q: "Can I send straight to an exchange?",
      a: "Yes, if the exchange gives you a Stellar deposit address starting with M. Xebra has no field for a memo, so do not send to a deposit address that needs one: send to your own Stellar wallet first, then forward it to the exchange with the memo. Whether an exchange credits a deposit that arrives this way is up to the exchange, so send a small amount first.",
    },
    {
      q: "Can I send from MetaMask?",
      a: "Yes. MetaMask, Rabby and other browser EVM wallets can send from the EVM chains listed here. The recipient is a Stellar address, so the USDC arrives in a Stellar wallet such as Freighter or LOBSTR, not in MetaMask.",
    },
    {
      q: "Does the recipient need XLM?",
      a: "The account needs the XLM Stellar reserves for it: see [the trustline](#trustline). Receiving costs the recipient nothing more when Xebra's relayer completes the transfer.",
    },
  ];
  const sources = [
    evm.length > 0 && "an EVM chain",
    has("solana") && "Solana",
    has("aptos") && "Aptos",
  ].filter((s): s is string => Boolean(s));
  const resumes = ids.filter((id) => !isEvmChainId(id)).map((id) => ENDPOINT_NAMES[id]);
  return {
    title: `Bridge USDC to Stellar from ${headline(ids)}`,
    description:
      "Send native USDC to a Stellar account over Circle's CCTP: the trustline you need, the chains you can send from, the fee, and what to do if it is stuck.",
    faq,
    body: `# Bridge USDC to Stellar

Send native USDC to a Stellar account from ${some(ids)}. Circle burns it on the chain you send from and mints the same amount of Circle's own USDC on Stellar. Circle does not deliver into Stellar by itself, so Xebra's relayer completes the mint and you sign nothing on Stellar.

## Trustline

The Stellar account has to exist and hold a USDC trustline before you send. The bridge checks both and will not start a transfer without them.

${bullets([
  `In your Stellar wallet, add the asset USDC from Circle's issuer, \`${STELLAR_ISSUER}\`.`,
  `Stellar holds back some XLM: 1 XLM for an account to exist and 0.5 XLM more for each trustline ([Stellar's documentation](${STELLAR_RESERVE_URL})).`,
])}

## Where you can send from

${table(
  ["From", "Circle signs after"],
  routes.map((r) => [routeLink(r, "from"), signedAfter(r.from)]),
)}

Xebra completes the mint once Circle has signed.

## What it costs

Xebra takes ${flatRule} out of what you send: ${flatExample(27)}. Circle charges no delivery fee into Stellar. You also pay the network fee on the chain you send from.
${sources.length ? `\nSend at least ${RELAYED_MIN_USDC} USDC from ${list(sources, "or")}. Xebra sets no maximum on these routes. The contracts have had no external audit.\n` : ""}
## How to send

1. Open [the bridge](/#bridge) and choose the chain you send from, then Stellar.${has("sui") ? " From Sui, use the [Sui page](/sui)." : ""}
2. Connect your wallet on that chain.
3. Enter the amount and the Stellar address: G for an account, or M for an exchange deposit address.
4. Sign. An EVM wallet asks you to approve the amount, confirm the transfer, then confirm Xebra's fee.
5. Keep the page open until it says the USDC has arrived.

## What you receive

Native USDC on Stellar, issued by Circle: [the asset USDC from ${STELLAR_ISSUER.slice(0, 4)}…${STELLAR_ISSUER.slice(-4)}](${STELLAR_ASSET_URL}). It is not a wrapped token.

## If it does not arrive

The USDC is not lost: a burn Circle has attested can still be minted.

${bullets([
  "If Xebra's relayer cannot finish it, the screen you sent from offers to complete it from your own Stellar wallet, for a network fee of a few hundredths of an XLM.",
  resumes.length > 0 &&
    `If you sent from ${list(resumes, "or")}, opening the bridge again in the same browser picks the transfer up.`,
  evm.length > 0 &&
    `If you sent from an EVM chain and closed the page, open \`${API_URL}/transfers/base/0x…\`, with your chain's name and the burn's transaction hash. It shows where the transfer stands and asks the relayer to finish it.`,
  "The claim page does not submit mints on Stellar.",
])}

## Questions

${questions(faq)}`,
  };
}

function fromStellar({ ids, routes, has }: Ends): Written {
  const xebraOn = (units: bigint) => {
    const share = (units * BigInt(FEES.bps)) / 10_000n;
    const floor = BigInt(Math.round(Number(FEES.minFeeUsdc) * 1_000_000));
    const fee = usdc(Number(share > floor ? share : floor));
    return fee.includes(".") ? fee : `${fee}.00`;
  };
  const delivery = (r: RouteInfo) => {
    if (r.to === "sui") return "Nothing: Circle does not deliver there";
    const base = `${usdc(r.deliveryCapUnits)} USDC`;
    return r.deliveryCapNewAccountUnits === null
      ? base
      : `${base} (${usdc(r.deliveryCapNewAccountUnits)} to open a new account)`;
  };
  const faq: Faq[] = [
    {
      q: "Which Stellar wallets work?",
      a: "Freighter and the LOBSTR browser extension. LOBSTR's phone app does not connect.",
    },
    {
      q: "Do I need gas where the USDC arrives?",
      a: `No, where Circle delivers: it pays that gas, and its delivery fee is paid as described under what it costs.${has("sui") ? " On Sui, tick the box to have Xebra pay the gas, or claim it with a Sui wallet that holds a little SUI." : ""}`,
    },
    {
      q: "Is there a limit?",
      a: `${stellarLimits}. The contracts have had no external audit. Circle's fee may be at most a tenth of the amount, and the bridge tells you if an amount is too small.`,
    },
  ];
  const addresses = [
    ids.some((id) => isEvmChainId(id)) &&
      "For an EVM chain, your address in MetaMask, Rabby or any other EVM wallet.",
    has("solana") &&
      "For Solana, your wallet's address in Phantom, Solflare or Backpack. The bridge finds its USDC account, and Circle opens one if it is missing, for a higher delivery fee shown before you sign.",
    has("sui") && "For Sui, your Sui address or .sui name.",
  ];
  return {
    title: `Send USDC from Stellar to ${headline(ids)}`,
    description:
      "Send native USDC from Stellar with one signature in Freighter or LOBSTR: the chains you can reach, the fee, receiving in your wallet, and stuck transfers.",
    faq,
    body: `# Move USDC from Stellar to another chain

Send native USDC from Stellar to ${some(ids)} with one signature in Freighter or the LOBSTR extension. Xebra's contract on Stellar takes its fee and hands the burn to Circle in that same transaction, so both happen or neither does.

## Where you can send

${table(
  ["To", "Most Circle may be paid to deliver"],
  routes.map((r) => [routeLink(r, "to"), delivery(r)]),
)}

These are the destinations the Stellar contract has switched on. A chain that is not in the table is not offered from Stellar.

## What it costs

Xebra's fee is **${wrapperRule}**. Circle's delivery fee is paid out of it, not added on top. If Circle's fee is the larger of the two, you pay Circle's fee.

${table(
  ["You send", "Xebra's fee"],
  [100n, 1_000n, 10_000n].map((n) => [
    `${n.toLocaleString("en-US")} USDC`,
    `${xebraOn(n * 1_000_000n)} USDC`,
  ]),
)}

The Stellar network fee is a fraction of a cent in XLM. The limit is ${stellarLimits}.

## How to send

1. Open [the bridge](/#bridge) and choose Stellar, then the destination.
2. Connect Freighter or the LOBSTR extension.
3. Enter the amount and the recipient's address. The bridge shows the fee and exactly what will arrive.
4. Sign once.

## Receiving in your own wallet

The bridge only needs an address, so you do not have to connect the receiving wallet.

${bullets(addresses)}

## If it does not arrive

The USDC is not lost. Once Circle has attested the burn, anyone can mint it: open [claim](/claim), choose Stellar, paste the transaction hash, and submit the mint from a wallet on the destination, paying that chain's gas.

## Questions

${questions(faq)}`,
  };
}

function toSui({ ids, routes, has, evm }: Ends): Written {
  const faq: Faq[] = [
    {
      q: "Do I need SUI to receive?",
      a: "No, when Xebra's relayer completes the transfer: it pays the Sui gas. Sending from Stellar, tick the box on the form to ask for that. You need a little SUI only if you claim the transfer yourself.",
    },
    {
      q: "Can I use a .sui name?",
      a: "Yes. The bridge looks up the address the name points to and shows it before you sign.",
    },
    {
      q: "Is this wUSDC?",
      a: "No. It is USDC issued by Circle on Sui. wUSDC is a wrapped copy from a third-party bridge and a different coin.",
    },
  ];
  const costs = [
    has("stellar") && `From Stellar, Xebra's fee is ${wrapperRule}. The limit is ${stellarLimits}.`,
    evm.length > 0 &&
      `From an EVM chain, Xebra takes ${flatRule} out of what you send: ${flatExample(8)}. Send at least ${RELAYED_MIN_USDC} USDC; Xebra sets no maximum.`,
  ];
  return {
    title: `Bridge USDC to Sui from ${headline(ids)}`,
    description:
      "Send native USDC to a Sui address or .sui name over Circle's CCTP, not wUSDC: the chains you can send from, the fee, and who pays the Sui gas.",
    faq,
    body: `# Bridge USDC to Sui

Send native USDC to any Sui address or .sui name from ${some(ids)}. Circle burns it on the chain you send from and mints the same amount on Sui. Circle does not deliver into Sui by itself, so Xebra's relayer or a Sui wallet submits the mint.

## Native USDC, not wUSDC

What arrives is USDC issued by Circle, coin type \`${SUI_USDC_TYPE}\`. wUSDC is a wrapped copy made by a third-party bridge and is a different coin. Xebra neither sends nor receives it.

## Who pays the Sui gas

${bullets([
  has("stellar") &&
    'Sending from Stellar: tick "Pay the Sui network fee for me" before you sign. Xebra\'s relayer then submits the mint and pays the gas.',
  evm.length > 0 &&
    "Sending from an EVM chain: Xebra's relayer submits the mint and pays the gas, with nothing to tick.",
  "Either way, keep the page open until it says the USDC has arrived.",
  "If Xebra does not finish it, any Sui wallet can, at [claim](/claim), for a little SUI gas.",
])}

## Where you can send from

${table(
  ["From", "Circle signs after"],
  routes.map((r) => [routeLink(r, "from"), signedAfter(r.from)]),
)}

## What it costs

Circle charges no delivery fee into Sui.

${bullets(costs)}

The contracts have had no external audit.

## How to send

1. Open [the bridge](/#bridge) and choose the chain you send from, then Sui.
2. Connect your wallet on that chain.
3. Enter the amount and the Sui address or .sui name.
4. Sign. An EVM wallet asks you to approve the amount, confirm the transfer, then confirm Xebra's fee.

## If it does not arrive

The USDC is not lost. Once Circle has attested the burn, open [claim](/claim), choose the chain you sent from, paste the transaction hash and connect a Sui wallet. The USDC goes to the address you named, whichever wallet signs.

## Questions

${questions(faq)}`,
  };
}

function fromSui({ ids, routes, has, evm }: Ends): Written {
  const forwarded = list(
    [evm.length > 0 && "an EVM chain", has("solana") && "Solana"].filter((s): s is string =>
      Boolean(s),
    ),
    "or",
  );
  const faq: Faq[] = [
    {
      q: "Do I need SUI to send?",
      a: "Yes, a little. Your Sui wallet pays Sui's network fee in SUI.",
    },
    {
      q: "Can I send wUSDC?",
      a: "No. The bridge sends only USDC issued by Circle on Sui. wUSDC is a wrapped copy and a different coin.",
    },
    {
      q: "Do I need a wallet on the destination?",
      a: "No, only an address. You would need one only to finish a transfer yourself that did not arrive.",
    },
  ];
  return {
    title: `Send USDC from Sui to ${headline(ids)}`,
    description:
      "Send native USDC from Sui with a Sui wallet such as Slush: the chains you can reach, the SUI you need for gas, the fee, and stuck transfers.",
    faq,
    body: `# Send USDC from Sui to another chain

Send native USDC from Sui to ${some(ids)} with a Sui wallet such as Slush. Circle burns it on Sui and mints the same amount of native USDC on the chain you send to.

## What you need

${bullets([
  "A Sui wallet holding the USDC.",
  "In the same wallet, a little SUI: Sui charges its network fee in SUI.",
  "The recipient's address on the chain you send to.",
])}

## Where you can send

${table(
  ["To", "Who completes it"],
  routes.map((r) => [
    routeLink(r, "to"),
    r.to === "stellar" ? "Xebra's relayer" : "Circle delivers",
  ]),
)}

## What it costs

Xebra takes ${flatRule} out of what you send, in the same transaction.${forwarded ? ` To ${forwarded}, Circle's delivery fee also comes out of the amount, quoted live before you sign.` : ""}${has("stellar") ? " Into Stellar, Circle charges nothing." : ""}
${
  has("stellar")
    ? `
## Sui to Stellar

The recipient is a Stellar account (G) or exchange deposit address (M), and the account must hold a [USDC trustline](/usdc-to-stellar#trustline) before you send. Xebra's relayer completes the mint. If it cannot, the Sui page offers to finish it from your own Stellar wallet, for a small network fee in XLM.
`
    : ""
}
## How to send

1. Open [the Sui page](/sui) and connect your Sui wallet.
2. Choose where to send.
3. Enter the amount and the recipient's address.
4. Sign once. Xebra's fee is part of the same transaction.

## If it does not arrive

The USDC is not lost. Opening [the Sui page](/sui) again in the same browser picks the transfer up.${forwarded ? ` For ${forwarded}, you can also open [claim](/claim), choose Sui, paste the transaction digest and submit the mint from a wallet on the destination, paying that chain's gas.` : ""}${has("stellar") ? " The claim page does not submit mints on Stellar." : ""}

## Questions

${questions(faq)}`,
  };
}

const WRITERS: Record<Hub["path"], (e: Ends) => Written> = {
  "/usdc-to-stellar": toStellar,
  "/usdc-from-stellar": fromStellar,
  "/usdc-to-sui": toSui,
  "/usdc-from-sui": fromSui,
};

/** A page for each hub that has a route on offer. */
export function hubDocs(routes: RouteInfo[]): Doc[] {
  return hubsWith(routes).map((hub) => {
    const { title, description, faq, body } = WRITERS[hub.path](ends(hub, routes));
    return {
      path: hub.path,
      markdownPath: md(hub.path),
      title,
      description,
      section: "docs",
      breadcrumb: [
        { name: "Xebra", path: "/" },
        { name: "Routes", path: "/routes" },
        { name: hub.label, path: hub.path },
      ],
      faq,
      markdown: `${body}\n`,
    };
  });
}
