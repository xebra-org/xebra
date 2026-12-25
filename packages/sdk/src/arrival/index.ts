/**
 * The burn that arrives through `contracts/stellar-arrival`, and the hook bytes it carries: a USDC
 * transfer into Stellar that is deposited into a vault in the same transaction that mints it, or
 * does nothing. The hook layout is documented in that contract's `src/parse.rs`.
 *
 * **The contract is on testnet only.** It is not deployed on mainnet and not audited, so nothing
 * here carries an address: the caller names every contract.
 *
 * A burn whose `mintRecipient` is the arrival contract can only be completed by it, and CCTP has no
 * refund: an address these functions refuse is one that would have left the USDC stuck for good.
 * They do not check that the beneficiary can receive USDC (account and trustline): do that before
 * burning.
 */
import { StrKey } from "@stellar/stellar-base";

const DOMAIN_STELLAR = 27;
const STANDARD_FINALITY = 2000;
const DELIVER = 0;
const DEPOSIT = 1;
const I128_MAX = (1n << 127n) - 1n;

export type Hex = `0x${string}`;

export interface ArrivalHookParams {
  /** The arrival contract id (C...). */
  arrival: string;
  /** The Stellar USDC contract id (C...). */
  usdc: string;
  /** Who the USDC, or the vault shares, are for: a G, C or M address. */
  beneficiary: string;
  /** USDC with 7 decimals. The contract takes none if it is over a tenth of what is minted. */
  fee: bigint;
  /**
   * Omit to deliver plain USDC. There is no list of allowed adapters: a hostile one named here can
   * keep this transfer, so an app must fix the address and show it.
   */
  deposit?: { adapter: string; minShares: bigint } | undefined;
}

export interface ArrivalBurnParams extends ArrivalHookParams {
  /** USDC to burn, in the source chain's units. */
  amount: bigint;
  /** USDC on the source chain. */
  burnToken: Hex;
  /** Circle's fee limit; 0 for a Standard transfer. */
  maxFee?: bigint;
  /** 2000 is Standard. */
  minFinality?: number;
}

/** The arguments of Circle's `depositForBurnWithHook`, in order. */
export type ArrivalBurnArgs = readonly [
  amount: bigint,
  destinationDomain: number,
  mintRecipient: Hex,
  burnToken: Hex,
  destinationCaller: Hex,
  maxFee: bigint,
  minFinalityThreshold: number,
  hookData: Hex,
];

function toHex(bytes: Uint8Array): Hex {
  let out = "0x";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out as Hex;
}

function requireContract(name: string, id: string): Uint8Array {
  if (StrKey.isValidContract(id ?? "")) {
    const bytes = StrKey.decodeContract(id);
    if (bytes.some((b) => b !== 0)) return bytes;
  }
  throw new Error(`${name} must be the id of a deployed contract (C...)`);
}

function u32(value: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, value);
  return out;
}

function i128(name: string, value: bigint): Uint8Array {
  if (typeof value !== "bigint" || value < 0n || value > I128_MAX) {
    throw new Error(`${name} must be a whole, non-negative BigInt`);
  }
  const out = new Uint8Array(16);
  const view = new DataView(out.buffer);
  view.setBigUint64(0, value >> 64n);
  view.setBigUint64(8, value & 0xffff_ffff_ffff_ffffn);
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The hook alone. Use {@link buildArrivalBurn} for a real burn: it also sets who may complete it. */
export function buildArrivalHook(params: ArrivalHookParams): Hex {
  const { arrival, usdc, beneficiary, fee, deposit } = params;
  requireContract("arrival", arrival);
  requireContract("usdc", usdc);
  if (beneficiary === arrival || beneficiary === usdc) {
    throw new Error(
      "beneficiary cannot be the arrival or USDC contract: the burn could never be completed",
    );
  }
  const known =
    StrKey.isValidEd25519PublicKey(beneficiary) ||
    StrKey.isValidContract(beneficiary) ||
    StrKey.isValidMed25519PublicKey(beneficiary);
  if (!known) throw new Error("beneficiary must be a Stellar G, C or M address");
  const strkey = new TextEncoder().encode(beneficiary);
  return toHex(
    concat([
      new Uint8Array(24), // reserved: zero keeps Circle's forwarding service out
      u32(0), // version
      u32(strkey.length),
      strkey,
      u32(deposit ? DEPOSIT : DELIVER),
      deposit ? requireContract("adapter", deposit.adapter) : new Uint8Array(32),
      i128("minShares", deposit ? deposit.minShares : 0n),
      i128("fee", fee),
    ]),
  );
}

/**
 * The arguments for `depositForBurnWithHook`. `mintRecipient` and `destinationCaller` are both the
 * arrival contract and cannot be set: with no `destinationCaller` anyone could mint into the
 * contract directly, and that USDC could never be moved again.
 */
export function buildArrivalBurn(params: ArrivalBurnParams): ArrivalBurnArgs {
  for (const name of ["mintRecipient", "destinationCaller"]) {
    if (name in params) {
      throw new Error(`${name} is always the arrival contract: do not pass it`);
    }
  }
  const { amount, burnToken, maxFee = 0n, minFinality = STANDARD_FINALITY, ...hook } = params;
  const hookData = buildArrivalHook(hook);
  const contract = toHex(requireContract("arrival", hook.arrival));
  return [amount, DOMAIN_STELLAR, contract, burnToken, contract, maxFee, minFinality, hookData];
}
