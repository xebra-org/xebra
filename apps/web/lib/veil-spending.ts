/**
 * Sending from a Veil wallet's spending account (G…) instead of the wallet itself (C…).
 *
 * Veil keeps money in two places. The wallet address (C…), which `connect()` shares, and the
 * spending account (G…), which pays Veil's network fees and is where Veil's own Send, Swap and Pay
 * spend from. Veil builds a Connect call with the spending account as the transaction's source, so
 * a `bridge()` whose `user` is that account needs no wallet signature: Veil reads it as an approval
 * by the "spending account" (Miracle656/veil frontend/wallet/lib/connectInvoke.ts) and asks for the
 * passkey before it signs.
 *
 * Veil never tells an app the G address up front, so the person pastes it once. A wrong one cannot
 * move anything: Veil refuses a call that needs approval from an address that is not the person's
 * own, inside its window, before the passkey.
 */
import { Asset, StrKey } from "@stellar/stellar-sdk";
import { VEIL_READ_TIMEOUT_MS, withVeilCheckTimeout } from "./veil-bridge";

export type VeilSpendSource = "wallet" | "spending";

export interface VeilSpendingChoice {
  source: VeilSpendSource;
  /** The spending account last pasted for this wallet, or "". Only ever a valid G address. */
  address: string;
}

export const VEIL_SPENDING_KEY = "xebra:veil-spending";

/** XLM, in stroops, the spending account must have free to pay for a transfer (about 0.015). */
export const VEIL_SPENDING_MIN_XLM = 500_000n;

/** Stellar's base reserve, 0.5 XLM, in stroops. */
const BASE_RESERVE = 5_000_000n;

/** Whether the text is a Stellar secret key, which must never be kept, shown back or sent. */
export function isSecretKey(raw: string): boolean {
  return StrKey.isValidEd25519SecretSeed(raw.trim());
}

/** The pasted spending address: the G address, or why it is not one. Both null for an empty field. */
export function parseSpendingAddress(raw: string): {
  address: string | null;
  problem: string | null;
} {
  const text = raw.trim();
  if (text === "") return { address: null, problem: null };
  if (StrKey.isValidEd25519PublicKey(text)) return { address: text, problem: null };
  const problem = isSecretKey(text)
    ? "That is a secret key. Never paste a secret key into any website. Paste the spending address instead, which starts with G."
    : StrKey.isValidContract(text)
      ? "That is your Veil wallet address (C…). The spending address is the other one, and it starts with G."
      : "That is not a Stellar address. The spending address starts with G and has 56 characters.";
  return { address: null, problem };
}

/**
 * The address a Stellar transfer spends from. Null when nothing is connected, or when the person
 * chose their Veil spending account and has not given a usable address: never silently the wallet.
 */
export function veilSpendFrom(s: {
  sendsWithVeil: boolean;
  /** The connected Stellar address. */
  wallet: string | null;
  source: VeilSpendSource;
  spending: string | null;
}): string | null {
  if (!s.wallet || !s.sendsWithVeil || s.source === "wallet") return s.wallet;
  return s.spending;
}

function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readAll(storage: Storage | null): Record<string, unknown> {
  try {
    const parsed = JSON.parse(storage?.getItem(VEIL_SPENDING_KEY) ?? "{}") as unknown;
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** What this browser remembers for a Veil wallet; the wallet balance when it remembers nothing. */
export function recallVeilSpending(
  wallet: string,
  storage: Storage | null = browserStorage(),
): VeilSpendingChoice {
  const saved = readAll(storage)[wallet] as Partial<VeilSpendingChoice> | undefined;
  return {
    source: saved?.source === "spending" ? "spending" : "wallet",
    address:
      typeof saved?.address === "string" && StrKey.isValidEd25519PublicKey(saved.address)
        ? saved.address
        : "",
  };
}

export function rememberVeilSpending(
  wallet: string,
  choice: VeilSpendingChoice,
  storage: Storage | null = browserStorage(),
): void {
  try {
    const address = StrKey.isValidEd25519PublicKey(choice.address) ? choice.address : "";
    storage?.setItem(
      VEIL_SPENDING_KEY,
      JSON.stringify({ ...readAll(storage), [wallet]: { source: choice.source, address } }),
    );
  } catch {
    // Blocked storage: the person pastes the address again next time.
  }
}

export interface SpendingAccount {
  exists: boolean;
  /** USDC in stroops; null when the account has no USDC trustline. */
  usdc: bigint | null;
  /** XLM above the reserve the network locks, in stroops. */
  xlmFree: bigint;
}

function stroops(xlm: unknown): bigint {
  const [whole = "0", frac = ""] = String(xlm ?? "0").split(".");
  return BigInt(whole) * 10_000_000n + BigInt(frac.padEnd(7, "0").slice(0, 7));
}

/** The USDC a spending account is asked about, and how to read its balance. */
export interface SpendingUsdc {
  /** The token contract the transfer spends; the account's trustline is matched against it. */
  sacAddress: string;
  networkPassphrase: string;
  /** The site's usual USDC read. Only asked of an account that has the trustline. */
  balance: () => Promise<bigint>;
}

/**
 * Reads what the checks need from a spending account. An outage throws: an account that could not
 * be read must never look missing or empty.
 *
 * Whether it can hold USDC is read from the account's own balances: a token read for an account with
 * no trustline fails with a bare contract error code, which looks like any other failure.
 */
export async function readSpendingAccount(
  horizonUrl: string,
  address: string,
  usdc: SpendingUsdc,
  fetchFn: typeof fetch = fetch,
): Promise<SpendingAccount> {
  const res = await fetchFn(`${horizonUrl}/accounts/${address}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) return { exists: false, usdc: null, xlmFree: 0n };
  if (!res.ok) throw new Error(`Horizon answered ${res.status} for the account`);
  const account = (await res.json()) as {
    subentry_count: number;
    num_sponsoring?: number;
    num_sponsored?: number;
    balances: Array<{
      asset_type: string;
      asset_code?: string;
      asset_issuer?: string;
      balance: string;
      selling_liabilities?: string;
    }>;
  };
  const native = account.balances.find((b) => b.asset_type === "native");
  const reserved =
    BigInt(
      2 + account.subentry_count + (account.num_sponsoring ?? 0) - (account.num_sponsored ?? 0),
    ) * BASE_RESERVE;
  const free = stroops(native?.balance) - stroops(native?.selling_liabilities) - reserved;

  const trusted = account.balances.some(
    (b) =>
      b.asset_code !== undefined &&
      b.asset_issuer !== undefined &&
      new Asset(b.asset_code, b.asset_issuer).contractId(usdc.networkPassphrase) ===
        usdc.sacAddress,
  );
  const held = trusted ? await withVeilCheckTimeout(usdc.balance(), VEIL_READ_TIMEOUT_MS) : null;
  return { exists: true, usdc: held, xlmFree: free > 0n ? free : 0n };
}

/** Why a spending account cannot send yet and what to do, or null when it can. */
export function spendingAccountProblem(a: SpendingAccount): string | null {
  if (!a.exists) {
    return "That account is not on Stellar yet, so there is nothing to send. Add some XLM and then USDC to your spending address in Veil.";
  }
  if (a.usdc === null) {
    return "That account holds no USDC yet. Receive USDC to your spending address in Veil, or send from your wallet balance instead.";
  }
  if (a.xlmFree < VEIL_SPENDING_MIN_XLM) {
    return "That account has too little XLM to pay the network fee. Add about 1 XLM to your spending address, then try again.";
  }
  return null;
}
