import type { Coin } from "@xebra/sdk";
import { EVM_CHAINS, OFT_COINS } from "@xebra/sdk/core";
import type { RouteMap } from "./route-map";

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
 * `usdc` is false where USDC cannot go, such as Stellar to Ethereum: then it is not offered.
 */
export function coinsFor(
  routes: readonly CoinRoute[],
  from: string,
  to: string,
  usdc = true,
): string[] {
  if (!isCoinPair(from, to)) return ["USDC"];
  const route = routes.find((r) => r.from === from && r.to === to);
  const listed = route?.coins ?? [];
  const others = listed.filter(isOftCoin);
  if (!usdc && others.length > 0) return others;
  return [...new Set(["USDC", ...listed])];
}

/** The USDC routes, plus the chains a source reaches only with a LayerZero coin. */
export function withCoinRoutes(map: RouteMap, routes: readonly CoinRoute[]): RouteMap {
  const out: Record<string, readonly string[]> = { ...map };
  for (const { from, to, coins } of routes) {
    const reach = out[from];
    if (!reach || reach.includes(to) || !isCoinPair(from, to) || !coins?.some(isOftCoin)) continue;
    out[from] = [...reach, to];
  }
  return out;
}

/** A coin that goes over LayerZero rather than Circle's CCTP. */
export const isOftCoin = (coin: string): coin is Exclude<Coin, "USDC"> =>
  (OFT_COINS as readonly string[]).includes(coin);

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

/**
 * Sends Xebra's signed fee once the send before it is in a ledger. Stellar queues one transaction
 * per account at a time, so a fee sent straight after the send is turned away. The server asked may
 * also be a ledger behind, so a refusal is tried again: it is the same signed transaction each time,
 * and the network takes it once at most.
 */
export async function submitFeeAfter(
  landed: () => Promise<void>,
  submit: () => Promise<unknown>,
  { tries = 5, waitMs = 4_000 }: { tries?: number; waitMs?: number } = {},
): Promise<void> {
  await landed();
  for (let left = tries - 1; ; left--) {
    try {
      await submit();
      return;
    } catch (err) {
      if (left <= 0) throw err;
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}
