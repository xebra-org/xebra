/**
 * "This much USDC, from Arc, into this Stellar vault, for this person": priced, turned into
 * transactions to sign, and followed until the vault shares are held. Used by the HTTP API
 * (`http.ts`) and by the assistant tools (`mcp.ts`).
 *
 * It holds no key of anybody's money. The two transactions are signed by whoever sends the USDC, and
 * the contract, not this service, decides who gets the shares.
 */
import { StrKey } from "@stellar/stellar-base";
import { verifyMessage } from "@xebra/sdk/core";
import { type Hex, encodeFunctionData, isHash } from "viem";
import { exact, parseUsdc } from "../amount.js";
import { arrivalBurn, arrivalFee, messengerAbi, usdcAbi } from "../lib/arc.js";
import type { Attested } from "../lib/circle.js";
import { ARC, STELLAR, arcTx, stellarTx } from "../lib/config.js";
import { type Arrival, Refused } from "../lib/stellar.js";

/** The networks, as this service needs them. Faked in tests; the real ones are in `live.ts`. */
export interface Networks {
  /** Vault shares (7 decimals) that `amount` USDC (7 decimals) buys now. */
  sharesFor(amount: bigint): Promise<bigint>;
  /** When the burn was mined, in Unix seconds, or undefined if Arc does not know it. */
  burnedAt(tx: Hex): Promise<number | undefined>;
  attested(tx: Hex): Promise<Attested | undefined>;
  findArrival(message: Uint8Array, since: number): Promise<Arrival | undefined>;
  /** Submits `arrive`. The submitter pays the network fee and decides nothing. */
  arrive(m: Attested): Promise<unknown>;
}

export type ProblemCode =
  | "bad_request"
  | "not_found"
  | "not_ready"
  | "vault_refused"
  | "unavailable";

export class Problem extends Error {
  constructor(
    readonly code: ProblemCode,
    message: string,
  ) {
    super(message);
  }
}

/** One vault on testnet. An adapter is never taken from a caller: a hostile one could keep the USDC. */
export const VAULTS = [
  {
    id: "defindex-usdc",
    name: "DeFindex USDC vault (testnet)",
    contract: STELLAR.vault,
    adapter: STELLAR.adapter,
    note: "No strategy, so it earns nothing.",
  },
] as const;

export interface Quote {
  from: "arc";
  vault: string;
  /** USDC, as decimal strings. */
  amount: string;
  fee: string;
  deposited: string;
  /** Vault shares, as decimal strings. */
  expectedShares: string;
  minShares: string;
}

export interface Step {
  id: "approve" | "burn";
  description: string;
  tx: { chainId: number; to: Hex; data: Hex; value: "0x0" };
}

export type DepositState =
  | "not_found"
  | "waiting_for_circle"
  | "ready_to_finish"
  | "deposited"
  | "delivered_as_usdc";

export interface Status {
  state: DepositState;
  burn: string;
  beneficiary?: string;
  arrival?: string;
  shares?: string;
  usdc?: string;
}

function readAmount(raw: unknown): bigint {
  const units = typeof raw === "string" ? parseUsdc(raw) : null;
  if (units === null) {
    throw new Problem("bad_request", 'amount must be text from "1" to "100", at most 6 decimals.');
  }
  return units;
}

/** Only an ordinary account: a contract that cannot sign has no way out if the vault keeps failing. */
function readBeneficiary(raw: unknown): string {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!StrKey.isValidEd25519PublicKey(text)) {
    throw new Problem("bad_request", "beneficiary must be a Stellar account address (G...).");
  }
  return text;
}

function readFrom(raw: unknown): "arc" {
  if (raw !== undefined && raw !== "arc") {
    throw new Problem("bad_request", 'from must be "arc", the only source on testnet.');
  }
  return "arc";
}

function readVault(raw: unknown) {
  const vault = VAULTS.find((v) => raw === undefined || v.id === raw || v.contract === raw);
  if (!vault) throw new Problem("bad_request", "Unknown vault. List them with GET /v1/vaults.");
  return vault;
}

function readTx(raw: unknown): Hex {
  const tx = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!isHash(tx)) {
    throw new Problem("bad_request", "tx must be the Arc transaction hash: 0x and 64 characters.");
  }
  return tx;
}

export function createDeposits(networks: Networks) {
  /** A failed read is ours to report, not a fact about the transfer. */
  const reach = async <T>(what: Promise<T>): Promise<T> => {
    try {
      return await what;
    } catch {
      throw new Problem("unavailable", "The test networks did not answer. Try again in a moment.");
    }
  };

  async function price(input: Record<string, unknown>) {
    const from = readFrom(input.from);
    const vault = readVault(input.vault);
    const amount = readAmount(input.amount);
    const fee = arrivalFee(amount);
    const net = amount * 10n - fee;
    const expected = await reach(networks.sharesFor(net));
    // The vault's price can move while the transfer travels. Below this it is refused, not filled.
    const minShares = (expected * 98n) / 100n;
    const quote: Quote = {
      from,
      vault: vault.id,
      amount: exact(amount, 6),
      fee: exact(fee, 7),
      deposited: exact(net, 7),
      expectedShares: exact(expected, 7),
      minShares: exact(minShares, 7),
    };
    return { quote, amount, minShares };
  }

  /** The page where a person checks the deposit and signs it. */
  function link(origin: string, amount: bigint, beneficiary?: string): string {
    const url = new URL("/", origin);
    url.searchParams.set("amount", exact(amount, 6));
    if (beneficiary) url.searchParams.set("for", beneficiary);
    return url.toString();
  }

  async function locate(rawTx: unknown) {
    const tx = readTx(rawTx);
    const since = await reach(networks.burnedAt(tx));
    if (since === undefined) return { tx, state: "not_found" } as const;
    const signed = await reach(networks.attested(tx));
    if (!signed) return { tx, state: "waiting_for_circle" } as const;
    let beneficiary: string;
    try {
      const burn = verifyMessage(signed.message, {
        tokenMessenger: STELLAR.tokenMessenger,
        arrivalContract: STELLAR.arrival,
        sources: [ARC.domain],
      });
      if (!burn.arrival) throw new Error("not an arrival");
      beneficiary = burn.recipient;
    } catch {
      throw new Problem("not_found", "That transaction is not a deposit made with this service.");
    }
    const arrival = await reach(networks.findArrival(signed.message, since));
    return { tx, state: "signed", signed, beneficiary, arrival } as const;
  }

  function describe(found: Awaited<ReturnType<typeof locate>>): Status {
    const burn = arcTx(found.tx);
    if (found.state !== "signed") return { state: found.state, burn };
    const { beneficiary, arrival } = found;
    if (!arrival) return { state: "ready_to_finish", burn, beneficiary };
    const done = { burn, beneficiary, arrival: stellarTx(arrival.hash) };
    return arrival.outcome === "deposited"
      ? { state: "deposited", ...done, shares: exact(arrival.shares, 7) }
      : { state: "delivered_as_usdc", ...done, usdc: exact(arrival.amount - arrival.fee, 7) };
  }

  return {
    quote: async (input: Record<string, unknown>) => (await price(input)).quote,

    async create(input: Record<string, unknown>, origin: string) {
      const beneficiary = readBeneficiary(input.beneficiary);
      const { quote, amount, minShares } = await price(input);
      const tx = (to: Hex, data: Hex): Step["tx"] => ({ chainId: ARC.id, to, data, value: "0x0" });
      const steps: Step[] = [
        {
          id: "approve",
          description: `Let Circle's contract take ${quote.amount} USDC.`,
          tx: tx(
            ARC.usdc,
            encodeFunctionData({
              abi: usdcAbi,
              functionName: "approve",
              args: [ARC.tokenMessenger, amount],
            }),
          ),
        },
        {
          id: "burn",
          description: `Send ${quote.amount} USDC into the vault for ${beneficiary}.`,
          tx: tx(
            ARC.tokenMessenger,
            encodeFunctionData({
              abi: messengerAbi,
              functionName: "depositForBurnWithHook",
              args: arrivalBurn({ beneficiary, amount, minShares }),
            }),
          ),
        },
      ];
      return { quote, beneficiary, steps, link: link(origin, amount, beneficiary) };
    },

    async createLink(input: Record<string, unknown>, origin: string) {
      const beneficiary =
        input.beneficiary === undefined ? undefined : readBeneficiary(input.beneficiary);
      const { quote, amount } = await price(input);
      return { quote, beneficiary, link: link(origin, amount, beneficiary) };
    },

    status: async (tx: unknown): Promise<Status> => describe(await locate(tx)),

    /** Submits the arrival. Safe to repeat: a transfer that has arrived is only reported. */
    async finish(rawTx: unknown): Promise<Status> {
      const found = await locate(rawTx);
      if (found.state === "not_found") {
        throw new Problem("not_found", "Arc testnet does not know that transaction.");
      }
      if (found.state !== "signed") {
        throw new Problem("not_ready", "Circle has not signed this transfer yet. Try again soon.");
      }
      if (found.arrival) return describe(found);
      try {
        await networks.arrive(found.signed);
      } catch (e) {
        // Somebody else may have finished it between the two reads.
        const now = await locate(rawTx);
        if (now.state === "signed" && now.arrival) return describe(now);
        if (e instanceof Refused && e.calls.includes("deposit")) {
          throw new Problem(
            "vault_refused",
            "The vault refused the deposit, so nothing arrived and nothing is lost. Try again later, or the beneficiary can sign arrive_plain to take plain USDC.",
          );
        }
        throw new Problem("unavailable", "Stellar testnet did not take it. Try again in a moment.");
      }
      return describe(await locate(rawTx));
    },
  };
}

export type Deposits = ReturnType<typeof createDeposits>;
