/** What a link from the API or an assistant asks for: `/?amount=5&for=G...`. */
import { parseUsdc } from "./amount.js";

export interface Order {
  /** USDC with 6 decimals. */
  amount: bigint;
  /** Who gets the vault shares. Without one, the visitor's own test account does. */
  beneficiary?: string;
}

export const DEFAULT_ORDER: Order = { amount: 2_000_000n };

/**
 * The order in a link, `DEFAULT_ORDER` with none, or null for a broken one: a link that cannot be
 * read must stop, never fall back to somebody else's address. The address's checksum is checked
 * where the transfer is built, before anything is signed.
 */
export function readOrder(search: string): Order | null {
  const params = new URLSearchParams(search);
  const amount = params.get("amount");
  const beneficiary = params.get("for");
  if (amount === null && beneficiary === null) return DEFAULT_ORDER;
  const units = parseUsdc(amount ?? "");
  if (units === null) return null;
  if (beneficiary === null) return { amount: units };
  return /^G[A-Z2-7]{55}$/.test(beneficiary) ? { amount: units, beneficiary } : null;
}
