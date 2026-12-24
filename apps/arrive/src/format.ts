/** 19898000n with 7 decimals -> "1.9898". Cuts, never rounds up: a balance must not look bigger. */
export function amount(value: bigint, decimals: number, places = 4): string {
  const unit = 10n ** BigInt(decimals);
  const cut = (value % unit).toString().padStart(decimals, "0").slice(0, places).replace(/0+$/, "");
  return `${value / unit}${cut ? `.${cut}` : ""}`;
}

export const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
