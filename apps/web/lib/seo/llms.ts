import {
  API_URL,
  CONTACT_EMAIL,
  DOCS_URL,
  NPM_URL,
  SITE_DESCRIPTION,
  SITE_URL,
  SOURCE_URL,
  X_URL,
  absoluteUrl,
} from "../site";
import { assetWording } from "./asset-wording";
import type { Doc } from "./docs";
import { FEES } from "./facts";
import { absoluteMarkdown } from "./markdown";
import { ENDPOINT_NAMES } from "./routes";

/**
 * `llms.txt` (llmstxt.org): a short index an assistant reads first, pointing at the Markdown copy of
 * every page. Built from the same documents as the pages, so it cannot fall out of step with them.
 */
export function llmsTxt(docs: Doc[]): string {
  const line = (d: Doc) => `- [${d.title}](${absoluteUrl(d.markdownPath)}): ${d.description}`;
  const of = (section: Doc["section"]) => docs.filter((d) => d.section === section).map(line);
  return `# Xebra

> ${SITE_DESCRIPTION}

Key facts, as of ${FEES.asOf}:

- Website: ${SITE_URL}. Mainnet only. The asset is ${assetWording()}, moved by Circle's Cross-Chain Transfer Protocol (CCTP): burned on one chain, minted by Circle on the other.
- From Stellar, Xebra's fee is ${FEES.bps / 100}% of the amount, at least ${FEES.minFeeUsdc} USDC; Circle's delivery fee is paid out of it. Transfers through Xebra's contracts are ${FEES.minTransferUsdc} to ${FEES.stellarMaxTransferUsdc} USDC from Stellar and ${FEES.minTransferUsdc} to ${FEES.arcMaxTransferUsdc} USDC from Arc.
- From chains without a Xebra contract, Xebra's fee is 0.01 USDC plus 0.01% of the amount.
- Circle's Forwarding Service delivers on most chains, usually within minutes. Into Stellar and Sui, Xebra's relayer or the recipient completes the mint. A transfer that is not delivered can be completed by anyone at ${absoluteUrl("/claim")}.
- The contracts are open source (${SOURCE_URL}) and have not had an external audit.

## For developers and agents

- [API description (OpenAPI)](${API_URL}/openapi.json): routes, quotes, unsigned transactions, transfer status.
- [MCP server](${absoluteUrl("/mcp")}): list routes, quote, create a transfer link for a person to sign, check status.
- [SDK on npm](${NPM_URL}): \`@xebra/sdk\`.
- [Developer docs](${DOCS_URL}/llms.txt)

## Docs

${[...of("overview"), ...of("docs")].join("\n")}

## Routes

${routeIndex(docs)}

## Optional

- [Everything above in one file](${absoluteUrl("/llms-full.txt")})
- [Source code](${SOURCE_URL})
- [Xebra on X](${X_URL})
- Partnerships and integrations: ${CONTACT_EMAIL}
- [Security policy](${SOURCE_URL}/blob/main/SECURITY.md)
`;
}

/**
 * Routes grouped by source, one line each: hundreds of near-identical entries bury the facts above
 * them. Each page's address is still here.
 */
function routeIndex(docs: Doc[]): string {
  const bySource = new Map<string, string[]>();
  for (const d of docs) {
    if (!d.route) continue;
    const from = ENDPOINT_NAMES[d.route.from];
    const link = `[${ENDPOINT_NAMES[d.route.to]}](${absoluteUrl(d.markdownPath)})`;
    bySource.set(from, [...(bySource.get(from) ?? []), link]);
  }
  return [...bySource].map(([from, to]) => `- From ${from} to: ${to.join(", ")}`).join("\n");
}

/** Every page's Markdown, in order, for an assistant that wants the whole site in one read. */
export function llmsFullTxt(docs: Doc[]): string {
  return docs
    .map((d) => `<!-- ${absoluteUrl(d.path)} -->\n\n${absoluteMarkdown(d.markdown).trim()}`)
    .join("\n\n---\n\n")
    .concat("\n");
}
