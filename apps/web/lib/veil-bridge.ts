import { type VeilSession, veilBridgeArgs } from "./wallets/veil";

/**
 * How long Circle's allowance lasts when Veil signs, in ledgers past the latest one.
 *
 * The wrapper refuses an allowance that ends more than 60 ledgers out (APPROVAL_TTL_LEDGERS in
 * contracts/stellar-cctp-wrapper-v2, Error #37), and Veil refuses one past 150
 * (frontend/wallet/lib/connectInvoke.ts, MAX_ALLOWANCE_LEDGERS). 60 is the wrapper's limit and the
 * same as the Freighter path: about five minutes to unlock, read and approve.
 */
export const VEIL_APPROVAL_TTL_LEDGERS = 60;

export interface VeilBridgeParams {
  wrapperContractId: string;
  /** The Veil wallet, a `C…` address. The USDC it holds is what the transfer spends. */
  user: string;
  amount: bigint;
  destinationDomain: number;
  mintRecipient: Uint8Array;
  maxFee: bigint;
  minFinalityThreshold: number;
  recipientNeedsAccount: boolean;
  recipientOwner: Uint8Array | null;
  maxWrapperFee: bigint;
  /** Seconds from now. The contract rejects anything beyond one hour. */
  ttlSeconds: number;
}

const HASH = /^[0-9a-f]{64}$/;

/**
 * Sends `bridge()` from a Veil wallet: one Veil request, one passkey approval.
 *
 * Veil builds the transaction, simulates it, shows the person every call and amount in it (the fee
 * transfer, the capped allowance to Circle's TokenMessenger, Circle's burn), signs the wallet's
 * authorization with the passkey, pays the network fee from the wallet's spending account and
 * submits. What comes back is a claim from the browser, so the caller confirms the hash on Stellar
 * (`waitForTx`) before treating it as sent, exactly as for a wallet-signed transfer.
 */
export async function submitBridgeWithVeil(
  session: VeilSession,
  server: { getLatestLedger(): Promise<{ sequence: number }> },
  p: VeilBridgeParams,
  now: number = Date.now(),
): Promise<{ txHash: string }> {
  if (p.amount <= 0n) throw new Error("amount must be greater than zero");
  if (p.ttlSeconds <= 0 || p.ttlSeconds > 3600) {
    throw new Error("ttlSeconds must be between 1 and 3600");
  }

  const { sequence } = await server.getLatestLedger();
  const args = veilBridgeArgs({
    user: p.user,
    amount: p.amount,
    destinationDomain: p.destinationDomain,
    mintRecipient: p.mintRecipient,
    maxFee: p.maxFee,
    minFinalityThreshold: p.minFinalityThreshold,
    recipientNeedsAccount: p.recipientNeedsAccount,
    recipientOwner: p.recipientOwner ?? new Uint8Array(32),
    approvalExpirationLedger: sequence + VEIL_APPROVAL_TTL_LEDGERS,
    maxWrapperFee: p.maxWrapperFee,
    deadline: BigInt(Math.floor(now / 1000) + p.ttlSeconds),
  });

  const r = await session.send({
    type: "invoke",
    contract: p.wrapperContractId,
    method: "bridge",
    args,
  });

  // Track only the transfer that was asked for. Anything else is not a hash this page may follow.
  if (
    r.contract !== p.wrapperContractId ||
    r.method !== "bridge" ||
    r.signer !== p.user ||
    typeof r.hash !== "string" ||
    !HASH.test(r.hash)
  ) {
    throw new Error(
      "Veil answered with a different transaction than the one asked for, so this page will not track it. Check your Veil wallet's activity before sending again.",
    );
  }
  return { txHash: r.hash };
}
