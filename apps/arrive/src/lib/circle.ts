import { IRIS, STELLAR } from "./config.js";
import { until } from "./wait.js";

export interface Attested {
  message: Uint8Array;
  attestation: Uint8Array;
}

const fromHex = (hex: string) =>
  Uint8Array.from(hex.replace(/^0x/, "").match(/../g) ?? [], (b) => Number.parseInt(b, 16));

/** Circle's signature over a burn, or undefined if it has not given one yet. */
export async function readAttested(domain: number, tx: string): Promise<Attested | undefined> {
  const res = await fetch(`${IRIS}/v2/messages/${domain}?transactionHash=${tx}`);
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error("Circle did not answer. Try again.");
  const found = (await res.json()).messages?.[0];
  if (found?.status !== "complete") return undefined;
  return { message: fromHex(found.message), attestation: fromHex(found.attestation) };
}

/** The same, waiting for it. */
export function attested(domain: number, tx: string): Promise<Attested> {
  return until(() => readAttested(domain, tx), {
    everyMs: 1500,
    forMs: 240_000,
    otherwise: "Circle has not signed this transfer yet. Try again in a minute.",
  });
}

/** What Circle's Forwarding Service asks to mint on `to`, in USDC with 6 decimals. */
export async function forwardFee(from: number, to: number): Promise<bigint> {
  const res = await fetch(`${IRIS}/v2/burn/USDC/fees/${from}/${to}?forward=true`);
  if (!res.ok) throw new Error("Circle did not give a price for test USDC. Try again.");
  const quotes: { finalityThreshold: number; forwardFee: { high: number } }[] = await res.json();
  const standard = quotes.find((q) => q.finalityThreshold === 2000);
  if (!standard) throw new Error("Circle did not give a price for test USDC. Try again.");
  return BigInt(standard.forwardFee.high);
}

/** One transfer out of a Stellar transaction, as Circle reports it. */
export interface Delivery {
  domain: number;
  /** 0x address, lower case. */
  recipient: string;
  /** USDC burned, 6 decimals. */
  burned: bigint;
  state: "waiting" | "delivered" | "failed";
  tx?: string;
}

export async function deliveries(tx: string): Promise<Delivery[]> {
  const res = await fetch(`${IRIS}/v2/messages/${STELLAR.domain}?transactionHash=${tx}`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error("Circle did not answer. Try again.");
  const { messages = [] } = await res.json();
  return messages.flatMap(
    (m: {
      forwardState?: string;
      forwardTxHash?: string;
      decodedMessage?: {
        destinationDomain: string;
        decodedMessageBody?: { mintRecipient: string; amount: string };
      };
    }) => {
      const body = m.decodedMessage?.decodedMessageBody;
      if (!m.decodedMessage || !body) return [];
      const state = m.forwardState?.toUpperCase();
      return {
        domain: Number(m.decodedMessage.destinationDomain),
        recipient: body.mintRecipient.toLowerCase(),
        burned: BigInt(body.amount),
        // CONFIRMED: the mint is in a block there. COMPLETE only follows once that block is final,
        // which on Base and Optimism takes minutes.
        state:
          state === "COMPLETE" || state === "CONFIRMED"
            ? "delivered"
            : state === "FAILED"
              ? "failed"
              : "waiting",
        ...(m.forwardTxHash ? { tx: m.forwardTxHash } : {}),
      };
    },
  );
}
