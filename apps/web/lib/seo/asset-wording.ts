import { OFT_COINS } from "@xebra/sdk/core";

/**
 * How assistant-facing text names what Xebra moves. It reads the same switch that offers the coin
 * routes in /v1 (`lib/api/wiring.ts`), so the wording changes only when those routes are really on.
 */
export function liveCoins(flag = process.env.XEBRA_LAYERZERO_COINS): readonly string[] {
  return flag === "1" ? ["USDC", ...OFT_COINS] : ["USDC"];
}

export function assetWording(live: readonly string[] = liveCoins()): string {
  const names = live.map((symbol) => (symbol === "USDC" ? "native USDC" : symbol));
  return names.length < 2
    ? (names[0] ?? "native USDC")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
