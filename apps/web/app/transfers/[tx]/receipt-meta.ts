import type { Metadata } from "next";
import { CHAIN_NAMES, type Chain } from "../../../components/bridge/chain-glyph";
import { SITE_URL } from "../../../lib/site";
import type { ReceiptFigures } from "../receipt";

export interface ReceiptMetaInput {
  source: string;
  to: string | null;
  sourceTx: string;
  date?: string;
}

/** The chain's display name. Not `send-ui`'s: that is a client module, which the server cannot call. */
export const chainName = (c: string): string => CHAIN_NAMES[c as Chain] ?? c;

/** Shortens a receiver address to at most 4…4 characters for public OG previews. */
export function shortReceiver(address: string | null | undefined): string | null {
  const clean = address?.trim();
  if (!clean) return null;
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 4)}…${clean.slice(-4)}`;
}

/** Builds per-transfer receipt metadata (title, OG image, and noindex robots). */
export function receiptMetadataFrom(
  transfer: ReceiptMetaInput | null,
  figures?: Pick<ReceiptFigures, "got" | "date"> | null,
): Metadata {
  if (!transfer) {
    return {
      title: "Transfer receipt",
      description: "A Xebra transfer, read from the chains.",
      robots: { index: false, follow: false },
    };
  }

  const from = chainName(transfer.source);
  const to = transfer.to ? chainName(transfer.to) : "Unknown";
  const amountPart = figures?.got ? `${figures.got.amount} ${figures.got.coin ?? "USDC"}, ` : "";
  const title = `${amountPart}${from} to ${to}`;
  const description = `Xebra transfer receipt: ${title}${figures?.date ? ` (${figures.date})` : ""}.`;
  const ogImage = `${SITE_URL}/og/transfers/${encodeURIComponent(transfer.sourceTx)}`;

  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}
