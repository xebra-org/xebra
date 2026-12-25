import { Asset } from "@stellar/stellar-sdk";
import { EVM_CHAINS, OFT_DEPLOYMENTS, type OftChain, type OftCoin } from "@xebra/sdk/core";
import { fetchStellarAccount } from "./stellar-can-hold";

const TIMEOUT_MS = 8_000;

/** `units` at `decimals` places, in the 6 a send carries. Anything finer is left out, never rounded up. */
const toSix = (units: bigint, decimals: number): bigint =>
  decimals >= 6 ? units / 10n ** BigInt(decimals - 6) : units * 10n ** BigInt(6 - decimals);

/**
 * What `owner` holds of a LayerZero coin on `chain`, in 6-decimal units: the most the form can send.
 * Null when it cannot be read, which is never shown as zero.
 *
 * On Stellar the line is matched by the asset's contract address, not by its code: anyone can issue
 * a token called USDT0.
 */
export async function readCoinBalance(p: {
  coin: OftCoin;
  chain: string;
  owner: string;
  horizonUrl: string;
  networkPassphrase: string;
  signal?: AbortSignal;
}): Promise<bigint | null> {
  const held = OFT_DEPLOYMENTS[p.coin][p.chain as OftChain];
  if (!held) return null;
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const signal = p.signal ? AbortSignal.any([p.signal, timeout]) : timeout;
  try {
    if (p.chain === "stellar") {
      const account = await fetchStellarAccount(p.horizonUrl, p.owner, fetch, signal);
      const line = account?.balances.find(
        (b) =>
          b.asset_code !== undefined &&
          b.asset_issuer !== undefined &&
          new Asset(b.asset_code, b.asset_issuer).contractId(p.networkPassphrase) === held.token,
      );
      if (!line) return 0n;
      const [whole = "0", part = ""] = line.balance.split(".");
      return toSix(BigInt(whole + part.padEnd(held.decimals, "0")), held.decimals);
    }
    const rpcUrl = (EVM_CHAINS as Record<string, { rpcUrl: string } | undefined>)[p.chain]?.rpcUrl;
    if (!rpcUrl) return null;
    const data = `0x70a08231${p.owner.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
    const r = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_call",
        params: [{ to: held.token, data }, "latest"],
      }),
      cache: "no-store",
      signal,
    });
    const { result } = (await r.json()) as { result?: unknown };
    if (!r.ok || typeof result !== "string" || !/^0x[0-9a-f]+$/i.test(result)) return null;
    return toSix(BigInt(result), held.decimals);
  } catch {
    return null;
  }
}
