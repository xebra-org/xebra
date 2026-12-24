/** Amounts as people write them, and as the chains count them. */

/** 19898000n with 7 decimals -> "1.9898". Cuts, never rounds up: a balance must not look bigger. */
export function shown(value: bigint, decimals: number, places = 4): string {
  const text = value.toString().padStart(decimals + 1, "0");
  const cut = text.slice(-decimals).slice(0, places).replace(/0+$/, "");
  return text.slice(0, -decimals) + (cut && `.${cut}`);
}

/** Every digit, for a machine to read. */
export const exact = (value: bigint, decimals: number) => shown(value, decimals, decimals);

/** The least and most a deposit can be here, in USDC with 6 decimals. */
export const MIN_USDC = 1_000_000n;
export const MAX_USDC = 100_000_000n;

/** "2.5" -> 2500000n, or null for anything out of range or that would have to be rounded. */
export function parseUsdc(text: string): bigint | null {
  const match = text.trim().match(/^(\d{1,9})(?:\.(\d{1,6}))?$/);
  if (!match) return null;
  const units = BigInt(match[1] ?? "0") * 1_000_000n + BigInt((match[2] ?? "").padEnd(6, "0"));
  return units >= MIN_USDC && units <= MAX_USDC ? units : null;
}

export const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
