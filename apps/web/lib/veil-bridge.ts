import type { UserError } from "./user-error";
import {
  VeilConnectError,
  type VeilSession,
  veilBridgeArgs,
  veilErrorMessage,
} from "./wallets/veil";

/**
 * The most one Veil request may move: 1,000 USDC, in Stellar's 7-decimal units.
 *
 * Veil counts everything a request lets leave the wallet together (Miracle656/veil
 * frontend/wallet/lib/connectInvoke.ts, MAX_PAY_AMOUNT). For `bridge()` that is the whole amount:
 * the wrapper's fee and Circle's allowance add up to it. Above this Veil refuses the request, so the
 * form stops first and says why.
 */
export const VEIL_MAX_SEND = 1000n * 10_000_000n;

/** Why an amount is too large to send from Veil in one go, or null when it is not. */
export function veilAmountProblem(amount: bigint | null): string | null {
  if (amount === null || amount <= VEIL_MAX_SEND) return null;
  return "Veil sends at most 1,000 USDC in one transfer. Send 1,000 or less, or connect Freighter or LOBSTR to send more at once.";
}

/**
 * How long the checks run before a Veil send stay good for opening Veil.
 *
 * Veil drops a request that has not arrived within about 8 seconds of its window opening, and a
 * window can only open inside a click. So with Veil the form runs the send-time checks (the
 * contract's settings, Circle's fee, a fresh price) in the background while the transfer is filled
 * in, and keeps them fresh; the click then opens Veil and sends at once. Checks older than this are
 * never used: the button waits for new ones instead.
 */
export const VEIL_CHECKS_VALID_MS = 30_000;
/** Fresh checks are run again this long after they were made, before they expire. */
export const VEIL_CHECK_REFRESH_MS = 20_000;
/** A changed transfer is checked once it has stopped changing for this long. */
export const VEIL_CHECK_DEBOUNCE_MS = 800;
/**
 * With no input for this long the refresh stops (an idle tab would otherwise check about 4,000 times
 * a day). The next interaction checks again, and until then the button waits.
 */
export const VEIL_CHECK_IDLE_MS = 3 * 60_000;

type Checked = { key: string; at: number };

/** Whether checks made at `ready.at` for transfer `ready.key` may still open Veil for `key`. */
export function veilChecksStillValid(ready: Checked | null, key: string, now: number): boolean {
  return ready !== null && ready.key === key && now - ready.at <= VEIL_CHECKS_VALID_MS;
}

/**
 * When to run the background checks next, in ms from `now`, or null for not at all.
 *
 * - `active`: Veil is the connected wallet, the form holds a transfer it would send, and the tab is
 *   in view. Otherwise nothing runs.
 * - `ready`: the last checks that passed; `failed`: the last that stopped a transfer.
 */
export function veilCheckDelay(s: {
  active: boolean;
  running: boolean;
  key: string;
  now: number;
  ready: Checked | null;
  failed: Checked | null;
  /** The person's last input on the page. Leave out to treat them as active. */
  lastActivityAt?: number;
}): number | null {
  if (!s.active || s.running) return null;
  const last = s.ready?.key === s.key ? s.ready : s.failed?.key === s.key ? s.failed : null;
  const delay = last
    ? Math.max(0, last.at + VEIL_CHECK_REFRESH_MS - s.now)
    : VEIL_CHECK_DEBOUNCE_MS;
  if (s.lastActivityAt !== undefined && s.now + delay - s.lastActivityAt >= VEIL_CHECK_IDLE_MS) {
    return null;
  }
  return delay;
}

function withoutActivity<T extends { lastActivityAt?: number }>(s: T): Omit<T, "lastActivityAt"> {
  const { lastActivityAt: _ignored, ...rest } = s;
  return rest;
}

/**
 * Whether the background checks are stopped only because nobody has used the page for a while: they
 * would run now if the person were active. The button then offers a refresh rather than claiming to
 * check.
 */
export function veilChecksPausedForIdle(s: Parameters<typeof veilCheckDelay>[0]): boolean {
  return veilCheckDelay(s) === null && veilCheckDelay(withoutActivity(s)) !== null;
}

/**
 * What the send button offers with Veil: send now; wait for checks of this exact transfer; a refresh,
 * when checks are paused for idleness (`paused`); or nothing, because the amount is over what Veil
 * takes in one request.
 *
 * `typedAmount` is what the field says, `sendAmount` what the checked quote would send. They must
 * be the same, so a price that lags the field can never send another amount.
 */
export function veilButtonState(s: {
  ready: Checked | null;
  key: string;
  now: number;
  typedAmount: bigint | null;
  sendAmount: bigint | null;
  paused?: boolean;
}): "send" | "checking" | "refresh" | "blocked" {
  if (
    (s.typedAmount !== null && s.typedAmount > VEIL_MAX_SEND) ||
    (s.sendAmount !== null && s.sendAmount > VEIL_MAX_SEND)
  ) {
    return "blocked";
  }
  if (s.typedAmount === null || s.sendAmount === null || s.typedAmount !== s.sendAmount) {
    return "checking";
  }
  if (veilChecksStillValid(s.ready, s.key, s.now)) return "send";
  return s.paused ? "refresh" : "checking";
}

/**
 * A background check that could not finish. Nobody has pressed anything, so whatever the cause (a
 * dropped connection, a timeout), nothing has been sent and the page simply tries again.
 */
export function veilBackgroundCheckError(err: unknown): UserError {
  return {
    tone: "info",
    title: "We couldn't check this transfer just now",
    body: "Nothing has been sent. We'll try again shortly.",
    steps: [],
    funds: "unmoved",
    detail: err instanceof Error ? err.message : String(err),
  };
}

/**
 * How long one round of background checks may take before the page gives up on it. Each is a few
 * small reads (the contract, Circle, a price); a connection that has dropped can leave one waiting
 * for far longer than that, and the page would then say nothing and never try again.
 */
export const VEIL_CHECK_TIMEOUT_MS = 15_000;

/** The background checks did not finish in time. Nothing was sent; the page tries again. */
export class VeilCheckTimeoutError extends Error {
  constructor() {
    super("The checks did not finish in time.");
    this.name = "VeilCheckTimeoutError";
  }
}

/** `work`, or a VeilCheckTimeoutError once `ms` has passed. The work itself is not cancelled. */
export function withVeilCheckTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new VeilCheckTimeoutError()), ms);
    work.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/**
 * What to show when a check could not read something (the contract, Circle's fee). After a press the
 * send-time wording stands. In the background nobody pressed anything and the page tries again by
 * itself, so it says that instead of telling the person to send again.
 */
export function veilCheckStopError(
  background: boolean,
  err: unknown,
  foreground: UserError,
): UserError {
  return background ? veilBackgroundCheckError(err) : foreground;
}

/** The transfer stopped before Veil was asked anything, so nothing was sent. */
export class VeilNotAskedError extends Error {
  constructor(
    message: string,
    /** The underlying failure, for "Technical details". */
    readonly detail = "",
  ) {
    super(message);
    this.name = "VeilNotAskedError";
  }
}

/**
 * Veil said it sent something, but not the transfer this page asked for: another contract, method,
 * wallet or network, or no readable hash. Money may have moved, so this is never "nothing was sent".
 */
export class VeilAnswerMismatchError extends Error {
  constructor(readonly txHash?: string) {
    super(
      "Veil answered with a different transaction than the one asked for, so this page will not track it.",
    );
    this.name = "VeilAnswerMismatchError";
  }
}

/**
 * Whether the USDC left the Veil wallet, judged from its balance: `moved` when it fell by the
 * transfer, `unmoved` when it did not change, `unknown` when a balance could not be read or fell by
 * some other amount.
 */
export type VeilMoney = "moved" | "unmoved" | "unknown";

/** The verdict from two balance readings, `before` the request and `after` Veil's window closed. */
export function veilMoneyAfterClose(
  before: bigint | null,
  after: bigint | null,
  amount: bigint,
): VeilMoney {
  if (before === null || after === null) return "unknown";
  const drop = before - after;
  if (drop >= amount) return "moved";
  // A balance that rose says nothing: a deposit can hide a transfer.
  return drop === 0n ? "unmoved" : "unknown";
}

/**
 * How long a transaction Veil built stays good (Miracle656/veil frontend/wallet/lib/txValidity.ts,
 * TX_VALID_SECONDS). Until then, one it had already sent when its window closed can still land.
 */
export const VEIL_TX_VALID_MS = 90_000;
/** Waited on top of that, for the last ledger it could be in and a node that is a little behind. */
const VEIL_SETTLE_MARGIN_MS = 30_000;
/** The watch gives up here, with no verdict, if the network's clock never gets far enough. */
const VEIL_WATCH_MAX_MS = 210_000;
/** The longest one balance or ledger read is waited for. */
export const VEIL_READ_TIMEOUT_MS = 10_000;
/**
 * The balance from before the send is waited for only this long: read any later, it could already
 * show the transfer, and an unchanged balance afterwards would then mean nothing.
 */
export const VEIL_BEFORE_READ_TIMEOUT_MS = 5_000;

/** When the latest ledger closed, in ms: the clock a transaction's deadline is judged by. */
export async function veilNetworkTime(
  horizonUrl: string,
  fetchFn: typeof fetch = fetch,
): Promise<number> {
  const res = await fetchFn(`${horizonUrl}/ledgers?order=desc&limit=1`, {
    cache: "no-store",
    signal: AbortSignal.timeout(VEIL_READ_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Horizon answered ${res.status} for the latest ledger`);
  const body = (await res.json()) as { _embedded?: { records?: Array<{ closed_at?: string }> } };
  const closedAt = Date.parse(body._embedded?.records?.[0]?.closed_at ?? "");
  if (Number.isNaN(closedAt)) throw new Error("Horizon gave no ledger close time");
  return closedAt;
}

/**
 * Veil's popup answers only "closed" or the hash: when its window shows a failure and the person
 * closes it, all we hear is `cancelled`, and that could also be a send still on its way. So when the
 * window closes with no hash, watch the sending balance for as long as that transaction could still
 * go through. It says `moved` as soon as the balance falls by the amount, and `unmoved` only after
 * the whole window, on both this device's clock and the network's, with the balance never having
 * changed. Anything else is `unknown`, and that too only after the window, so that the form stays
 * busy while a second send could double the first.
 *
 * `read` is the wallet's current balance; `before` the balance when the request was made;
 * `networkTime` the close time of the latest ledger.
 */
export async function checkVeilMoney(
  read: () => Promise<bigint>,
  before: bigint | null,
  amount: bigint,
  {
    networkTime,
    waitMs = 5000,
    readTimeoutMs = VEIL_READ_TIMEOUT_MS,
    now = Date.now,
    sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  }: {
    networkTime: () => Promise<number>;
    waitMs?: number;
    readTimeoutMs?: number;
    now?: () => number;
    sleep?: (ms: number) => Promise<void>;
  },
): Promise<VeilMoney> {
  const closedAt = now();
  const settled = closedAt + VEIL_TX_VALID_MS + VEIL_SETTLE_MARGIN_MS;
  let changed = false;
  for (;;) {
    // The ledger's time is read first, so the balance read after it has seen that ledger.
    const ledger = await withVeilCheckTimeout(networkTime(), readTimeoutMs).catch(() => null);
    const after = await withVeilCheckTimeout(read(), readTimeoutMs).catch(() => null);
    const verdict = veilMoneyAfterClose(before, after, amount);
    if (verdict === "moved") return verdict;
    if (before !== null && after !== null && after !== before) changed = true;
    if (after !== null && ledger !== null && now() >= settled && ledger >= settled) {
      return changed ? "unknown" : verdict;
    }
    if (now() - closedAt >= VEIL_WATCH_MAX_MS) return "unknown";
    await sleep(waitMs);
  }
}

/** A sentence from Veil that is fit to show: short, one line, no host-error dump. */
function plainReason(reason: string): boolean {
  return reason.length <= 160 && !/[\n\r]|HostError|Error\(|enforce mode|simulation/i.test(reason);
}

/**
 * Veil shows its refusal of a spending address that is not the person's own only in its window, and
 * answers this page with "closed" when they close it. So the form says what to do about it.
 */
const WRONG_SPENDING_ADDRESS_STEP =
  "If Veil's window said the call needs approval from an address that is not your wallet, the spending address here is not this Veil wallet's. In Veil, open Receive, copy the Spending address, paste it here and send again.";

/** The Veil window closed, or Veil refused, with no hash: what the form says given what the balance showed. */
function veilClosedError(
  err: VeilConnectError,
  money: VeilMoney | undefined,
  fromSpending: boolean,
): UserError {
  const refused = err.code === "refused";
  const detail = refused ? err.message : "";
  const balance = fromSpending
    ? "The USDC balance of your spending account"
    : "Your USDC balance in Veil";
  const addressStep = fromSpending ? [WRONG_SPENDING_ADDRESS_STEP] : [];
  if (money === "unmoved") {
    const waited = `${balance} hadn't gone down after 2 minutes, the longest a sent transfer could still take, so nothing was sent.`;
    return {
      tone: "alarm",
      title: "Veil didn't send the transfer",
      body: refused
        ? `Veil refused the request. ${waited}`
        : `The Veil window closed without a result. ${waited}`,
      steps: [
        ...addressStep,
        refused
          ? "If it keeps happening, copy the technical details below and message us."
          : "If Veil's window showed a message, message us with what it said.",
      ],
      funds: null,
      detail,
    };
  }
  if (money === "moved") {
    return {
      tone: "alarm",
      title: "Your Veil balance went down",
      body: `Veil closed without telling us, but ${balance.charAt(0).toLowerCase()}${balance.slice(1)} went down by the transfer amount, so the transfer may have gone out.`,
      steps: [
        "Check your Veil wallet's activity to find the transaction.",
        "Don't send again until you have found it.",
      ],
      funds: "uncertain",
      detail,
    };
  }
  const said = refused && plainReason(err.message) ? ` ${err.message}` : "";
  return {
    tone: "alarm",
    title: "Veil didn't send the transfer",
    body: refused
      ? `Veil did not complete this transfer.${said} We couldn't tell from your balance whether anything left your wallet.`
      : "The Veil window closed before Veil answered, and we couldn't tell from your balance whether anything left. If you had not approved yet, nothing was sent.",
    steps: ["Check your Veil wallet's activity before sending again.", ...addressStep],
    funds: "uncertain",
    detail,
  };
}

/**
 * What the form shows when sending from Veil fails, with how sure it is about the money. `money` is
 * what the sending address's balance showed after Veil's window closed, when the form checked.
 * `fromSpending` when the transfer spends the spending account (G…) rather than the wallet.
 */
export function veilSendError(
  err: unknown,
  money?: VeilMoney,
  { fromSpending = false }: { fromSpending?: boolean } = {},
): UserError {
  if (err instanceof VeilNotAskedError) {
    return {
      tone: "alarm",
      title: "The transfer wasn't sent",
      body: err.message,
      steps: [],
      funds: "unmoved",
      detail: err.detail,
    };
  }
  if (err instanceof VeilAnswerMismatchError) {
    return {
      tone: "alarm",
      title: "We can't confirm what Veil sent",
      body: `${err.message} Your USDC may have left your Veil wallet.`,
      steps: [
        err.txHash
          ? "Look up the transaction below on a Stellar explorer, or check your Veil wallet's activity."
          : "Check your Veil wallet's activity.",
        "Find out whether this transfer went out before you start another.",
      ],
      funds: "uncertain",
      txHash: err.txHash,
      detail: "",
    };
  }
  if (err instanceof VeilConnectError && err.code === "timeout") {
    // No answer is not a refusal and not a closed window: the money may or may not have left.
    return {
      tone: "alarm",
      title: "We haven't heard from Veil",
      body: veilErrorMessage(err),
      steps: ["Check your Veil wallet's activity to see whether this transfer went out."],
      funds: "uncertain",
      detail: "",
    };
  }
  if (err instanceof VeilConnectError && err.code === "blocked") {
    return {
      tone: "alarm",
      title: "Veil's window didn't open",
      body: veilErrorMessage(err),
      steps: [],
      funds: "unmoved",
      detail: "",
    };
  }
  if (err instanceof VeilConnectError) return veilClosedError(err, money, fromSpending);
  const body = veilErrorMessage(err);
  return {
    tone: "alarm",
    title: "Veil didn't send the transfer",
    body,
    steps: ["Check your Veil wallet's activity before sending again."],
    funds: "uncertain",
    detail: body,
  };
}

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
  /**
   * Whose USDC the transfer spends: the Veil wallet (`C…`), or its spending account (`G…`), in
   * which case `wallet` names the wallet that is connected.
   */
  user: string;
  /** The connected Veil wallet (`C…`), when `user` is its spending account. */
  wallet?: string;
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
  /** The network this page sends on. Veil's answer must name the same one. */
  network: "mainnet" | "testnet";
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
  // Everything up to the request itself happens before Veil is asked anything: a failure here
  // means nothing was sent, and is said so.
  if (p.amount <= 0n) {
    throw new VeilNotAskedError(
      "The amount must be more than zero. Nothing was sent.",
      "amount must be greater than zero",
    );
  }
  const overCap = veilAmountProblem(p.amount);
  if (overCap) throw new VeilNotAskedError(`${overCap} Nothing was sent.`);
  if (p.ttlSeconds <= 0 || p.ttlSeconds > 3600) {
    throw new VeilNotAskedError(
      "This transfer could not be prepared. Nothing was sent. Reload the page and try again.",
      "ttlSeconds must be between 1 and 3600",
    );
  }

  let sequence: number;
  try {
    ({ sequence } = await withVeilCheckTimeout(server.getLatestLedger(), VEIL_CHECK_TIMEOUT_MS));
  } catch (err) {
    throw new VeilNotAskedError(
      "We couldn't reach the Stellar network to prepare the transfer, so Veil was not asked anything and nothing was sent. Try again in a moment.",
      err instanceof Error ? err.message : String(err),
    );
  }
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
  // `signer` is the connected wallet either way; `from` is the spending account that carried the
  // transaction, so it must be the sender when that is whose USDC was asked for.
  const wallet = p.wallet ?? p.user;
  if (
    r.contract !== p.wrapperContractId ||
    r.method !== "bridge" ||
    r.signer !== wallet ||
    (p.user !== wallet && r.from !== p.user) ||
    r.network !== p.network ||
    typeof r.hash !== "string" ||
    !HASH.test(r.hash)
  ) {
    throw new VeilAnswerMismatchError(
      typeof r.hash === "string" && HASH.test(r.hash) ? r.hash : undefined,
    );
  }
  return { txHash: r.hash };
}
