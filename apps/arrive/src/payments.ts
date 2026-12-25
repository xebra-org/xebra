/** The list of people to pay: what a payment is, and how one is typed or pasted. */
import { parseUsdc } from "./amount.js";

/** Where the testnet batch router can deliver. https://developers.circle.com/cctp/cctp-supported-blockchains */
export const CHAINS = {
  arc: { name: "Arc", domain: 26, explorer: "https://testnet.arcscan.app" },
  base: { name: "Base", domain: 6, explorer: "https://sepolia.basescan.org" },
  avalanche: { name: "Avalanche", domain: 1, explorer: "https://testnet.snowtrace.io" },
  optimism: { name: "Optimism", domain: 2, explorer: "https://sepolia-optimism.etherscan.io" },
  polygon: { name: "Polygon", domain: 7, explorer: "https://amoy.polygonscan.com" },
} as const;
export type ChainId = keyof typeof CHAINS;
export const CHAIN_IDS = Object.keys(CHAINS) as ChainId[];

/**
 * Stellar limits what one transaction may record, and a sixth payment goes over it. Simulation does
 * not notice, so the limit has to be kept here (contracts/stellar-batch-router/README.md).
 */
export const MAX_PAYMENTS = 5;
/** Circle's delivery fee may be a tenth of a payment at most. Arc's testnet fee has passed 0.2 USDC. */
const MIN_PAYMENT = 3_000_000n;

export interface Payment {
  chain: ChainId;
  /** 0x address. */
  address: string;
  /** USDC with 6 decimals. */
  amount: bigint;
}

export interface Price {
  /** The most Circle may take to deliver, 7 decimals. */
  maxFee: bigint;
  /** The whole fee, Circle's delivery included, 7 decimals. */
  fee: bigint;
  /** USDC sent on after the fee, 6 decimals. Circle's own fee, if any is left to take, comes out of it. */
  burned: bigint;
}

/** A row as it is being typed. */
export interface Draft {
  id: number;
  chain: ChainId;
  address: string;
  amount: string;
}

export type Checked = { payment: Payment } | { problem: string };

export function check(draft: Draft): Checked {
  const address = draft.address.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
    return { problem: address ? "That is not a 0x address." : "Add an address." };
  }
  if (/^0x0{40}$/.test(address)) return { problem: "That address belongs to nobody." };
  const amount = parseUsdc(draft.amount);
  if (amount === null || amount < MIN_PAYMENT) return { problem: "Send from 3 to 100 USDC." };
  return { payment: { chain: draft.chain, address, amount } };
}

/**
 * A pasted list, one payment a line: chain, address and amount in any order, split by commas, tabs
 * or spaces. Every line must read, or none is taken: a dropped line is somebody not paid.
 */
export function parseList(text: string): Omit<Draft, "id">[] | { problem: string } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return { problem: "Paste at least one payment." };
  if (lines.length > MAX_PAYMENTS) {
    return {
      problem: `One signature can pay ${MAX_PAYMENTS} people. That list has ${lines.length}.`,
    };
  }
  const rows: Omit<Draft, "id">[] = [];
  for (const [i, line] of lines.entries()) {
    const words = line.split(/[\s,;]+/).filter(Boolean);
    const address = words.find((w) => w.startsWith("0x"));
    const chain = CHAIN_IDS.find((c) => words.some((w) => w.toLowerCase() === c));
    const amount = words.find((w) => /^\d+(\.\d+)?$/.test(w));
    if (words.length !== 3 || !address || !chain || !amount) {
      return { problem: `Line ${i + 1} needs a chain, an address and an amount.` };
    }
    rows.push({ chain, address, amount });
  }
  return rows;
}
