import type { Coin } from "@xebra/sdk";
import { EVM_CHAINS } from "@xebra/sdk/core";

/** What `GET /v1/routes` says about one route, as far as coins go. */
export interface CoinRoute {
  from: string;
  to: string;
  coins?: readonly string[] | undefined;
}

/** LayerZero coins run between Stellar and an EVM chain, and nowhere else. */
export function isCoinPair(from: string, to: string): boolean {
  const evm = (id: string) => Object.hasOwn(EVM_CHAINS, id);
  return (from === "stellar" && evm(to)) || (to === "stellar" && evm(from));
}

/**
 * The coins a route can carry, USDC first, then the others in the order the API lists them. Asked
 * of the API rather than assumed: a coin is on a route only while Xebra has it switched on there.
 */
export function coinsFor(routes: readonly CoinRoute[], from: string, to: string): string[] {
  if (!isCoinPair(from, to)) return ["USDC"];
  const route = routes.find((r) => r.from === from && r.to === to);
  const listed = route?.coins ?? [];
  return [...new Set(["USDC", ...listed])];
}

/** A coin that goes over LayerZero rather than Circle's CCTP. */
export const isOftCoin = (coin: string): coin is Exclude<Coin, "USDC"> =>
  coin === "USDT0" || coin === "PYUSD" || coin === "USDe";

/** A wei amount, as the API writes it (decimal), in the hex a wallet's `value` takes. */
export function weiToHex(value: string): `0x${string}` {
  return `0x${BigInt(value).toString(16)}`;
}

/** Where a send is on LayerZero Scan, for the person to open if it stalls. */
export const scanUrl = (tx: string) => `https://layerzeroscan.com/tx/${tx}`;

/** How far along the "On the way" screen a status is: sent, checked on the way, arrived. */
export function movingStep(state: string): 1 | 2 | 4 {
  if (state === "delivered") return 4;
  if (state === "delivering") return 2;
  return 1;
}
