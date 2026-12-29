"use client";

import type { CircleHealth } from "@xebra/cctp-client";
import {
  type DeepLink,
  type DestinationId,
  type DomainForwardConfig,
  type FeeParams,
  type MaxFeeChoice,
  STELLAR_CCTP_DOMAIN,
  chooseMaxFee,
  formatUsdc,
  minimumForwardedAmount,
  parseUsdc,
  stellarDestination,
  stellarDestinations,
  suggestedMinimum,
  withTableCeiling,
} from "@xebra/sdk/core";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { takeCarriedAddress } from "../../lib/address-family";
import { friendlyAmountError } from "../../lib/amount-error";
import {
  type BridgeChainConfig,
  type BridgeQuote,
  BridgeSubmitError,
  StellarTxNotFoundError,
  getUsdcBalance,
  getWrapperDomains,
  getWrapperFeeParams,
  quoteBridge,
  submitBridge,
  waitForTx,
} from "../../lib/cctp-bridge";
import { type DeliveryView, getDelivery, getRouteHealth } from "../../lib/circle-status";
import { env, isCctpRailConfigured } from "../../lib/env";
import { formatError, reportError } from "../../lib/format-error";
import { type MessageKey, t } from "../../lib/i18n";
import { rich } from "../../lib/i18n/rich";
import { linkFields } from "../../lib/link-prefill";
import { unitsToInput } from "../../lib/max-amount";
import { noteArrived, noteSent } from "../../lib/my-transfers";
import { type RecipientResolution, resolveRecipient } from "../../lib/solana-recipient";
import { stellarRpc } from "../../lib/stellar-rpc";
import { relayToSui, suiRelayAvailable } from "../../lib/stellar-sui-relay";
import { recallStellarTransfer, rememberStellarTransfer } from "../../lib/stellar-transfer";
import { useLastActivity, usePageVisible } from "../../lib/use-page-visible";
import { firstTo, useRouteSync } from "../../lib/use-route-sync";
import {
  type ErrorContext,
  type UserError,
  describeError,
  isReadable,
  messageError,
} from "../../lib/user-error";
import {
  VEIL_BEFORE_READ_TIMEOUT_MS,
  VEIL_CHECKS_VALID_MS,
  VEIL_CHECK_TIMEOUT_MS,
  type VeilMoney,
  checkVeilMoney,
  submitBridgeWithVeil,
  veilAmountProblem,
  veilBackgroundCheckError,
  veilButtonState,
  veilCheckDelay,
  veilCheckStopError,
  veilChecksPausedForIdle,
  veilChecksStillValid,
  veilNetworkTime,
  veilSendError,
  withVeilCheckTimeout,
} from "../../lib/veil-bridge";
import {
  type SpendingAccount,
  type VeilSpendingChoice,
  isSecretKey,
  parseSpendingAddress,
  readSpendingAccount,
  recallVeilSpending,
  rememberVeilSpending,
  spendingAccountProblem,
  veilSpendFrom,
} from "../../lib/veil-spending";
import {
  VEIL_WALLET_KEY,
  VeilConnectError,
  type VeilSession,
  openVeilWindow,
  veilAppId,
} from "../../lib/wallets/veil";
import { Button } from "../ui/button";
import { ErrorNotice } from "../ui/error-notice";
import { Notice } from "../ui/notice";
import { StripeRule } from "../ui/stripe-rule";
import { useWallets } from "../wallet/wallet-provider";
import { ChainPicker, PickerLabel } from "./chain-picker";
import { CHECK_PENDING, CHECK_STEP } from "./progress-words";
import { CopyButton } from "./receipt";
import { SuiNameStatus, SuiRecipientPanel, UseMyWallet } from "./recipient-panels";
import { RouteTrack } from "./route-track";
import { SolanaReceiveLine } from "./send-receiver";
import {
  AddressField,
  AmountField,
  CoinLogo,
  DonePass,
  MovingScreen,
  ReviewScreen,
  SendBody,
  SendCta,
  TheyGet,
  today,
} from "./send-ui";
import { useDebouncedAmountError } from "./use-debounced-error";
import { useSuiRecipient } from "./use-sui-name";
import { VeilSource } from "./veil-source";

/**
 * One job: move USDC from Stellar to Solana or an EVM chain over Circle's CCTP, through Xebra's
 * wrapper.
 * The bridge screen (`app/page.tsx`) shows this form when the source is Stellar; a transfer that
 * starts on an EVM chain is `evm-bridge-form.tsx`.
 *
 * # What is deliberately not asked
 *
 * There is no destination-asset field. CCTP is burn-and-mint of the *same* asset, so the
 * destination is native USDC by definition — asking which token would be asking which dollar.
 * It previously was a free-text SPL mint box, which was worse than redundant: the value
 * silently selected the routing rail, so a typo quietly became a different product, and the
 * placeholder was mainnet USDC even on testnet.
 *
 * The amount and the destination address are the only two things only the user can know.
 *
 * # Which chains are offered is read from the contract
 *
 * The wrapper sends only to the CCTP domains it has committed, and adding one takes a 48-hour
 * timelock. So the picker shows an EVM chain only when the build names it *and* the contract has
 * committed it (`stellarDestinations`), read once when the form opens and again every minute. A
 * chain appears by itself the moment its commit lands, and one the contract does not have is never
 * offered, because a transfer to it would be refused at signing.
 *
 * # Fee figures come from the contract
 *
 * The breakdown is read by simulating the wrapper's own `quote()`. Recomputing the fee in
 * TypeScript would drift the moment a `commit_params` lands, and the 10-stroop flooring
 * (7-decimal Stellar USDC vs CCTP's 6-decimal canonical form) is easy to get subtly wrong.
 *
 * # Where the design lives
 *
 * Nothing here styles itself from scratch. The plate, the fields, the rules and the buttons
 * are `components/ui/*`, so the screen that sends money cannot drift away from the one
 * that recovers it (`app/claim`). See `tailwind.config.ts` for the tokens.
 */

/** Standard finality, the only kind Stellar has: Fast Transfer is not available from Stellar. */
const STANDARD_FINALITY_THRESHOLD = 2000;
/** How long a signed request stays valid. The contract caps this at one hour. */
const REQUEST_TTL_SECONDS = 600;

/** Stop polling after ~30 minutes without progress. */
const POLL_CAP_MS = 30 * 60_000;
/** How many consecutive status poll failures before alerting the user. */
const CONSECUTIVE_POLL_FAILURES_THRESHOLD = 5;
/** Backoff interval when consecutive poll failures occur. */
const POLL_BACKOFF_MS = 30_000;
/**
 * Horizon ingests a ledger a few seconds after it closes, so a 404 only proves a burn missed its
 * time bound when Horizon gives it at least this long after the transaction's `maxTime`.
 */
export const HORIZON_INGEST_GRACE_MS = 15_000;
/**
 * Maximum Horizon re-check rounds in `waiting-stellar` (each waits up to 15 s after a 5 s pause),
 * counted once the time bound has passed (or from the start for a burn with no time bound), before
 * giving up as unconfirmed.
 */
export const STELLAR_RECHECK_MAX_ROUNDS = 6;

export type StellarWaitOutcome = "confirmed" | "failed" | "timeout" | "expired" | "unconfirmed";

export type StellarBurnReceiptState =
  | {
      kind: "burned";
      txHash: string;
      explorerUrl: string;
      pollCircle: true;
    }
  | {
      kind: "failed";
      txHash: string;
      explorerUrl: string;
      message: string;
      pollCircle: false;
    }
  | {
      kind: "not-sent";
      txHash: string;
      explorerUrl: string;
      message: string;
      pollCircle: false;
    }
  | {
      kind: "waiting-stellar";
      txHash: string;
      explorerUrl: string;
      statusText: string;
      /** The signed transaction's upper time bound (ms since epoch), when it has one. */
      deadlineMs?: number;
      pollCircle: false;
    }
  | {
      /** Horizon never proved the burn missing: it may have landed, so retrying is not safe. */
      kind: "unconfirmed";
      txHash: string;
      explorerUrl: string;
      message: string;
      deadlineMs?: number;
      pollCircle: false;
    };

/** Builds the stellar.expert transaction URL for the configured Stellar network. */
export function stellarExplorerTxUrl(txHash: string, networkPassphrase?: string): string {
  const network = networkPassphrase?.includes("Test SDF") ? "testnet" : "public";
  return `https://stellar.expert/explorer/${network}/tx/${txHash}`;
}

/** Classifies a `waitForTx` failure as an on-chain rejection or an unresolved confirmation wait. */
export function classifyStellarWaitError(
  err: unknown,
): Exclude<StellarWaitOutcome, "confirmed" | "expired"> {
  if (err instanceof Error && err.message.includes("was included in a ledger but failed")) {
    return "failed";
  }
  return "timeout";
}

/**
 * Maps a Soroban submit's confirmation outcome into the form's receipt state so failed or expired
 * burns re-enable retry, timed-out waits never blame Circle, and a burn Horizon could not account
 * for keeps its hash and the form locked.
 */
export function mapStellarBurnResult(
  outcome: StellarWaitOutcome,
  txHash: string,
  networkPassphrase?: string,
  deadlineMs?: number,
): StellarBurnReceiptState {
  const explorerUrl = stellarExplorerTxUrl(txHash, networkPassphrase);
  const deadline = deadlineMs === undefined ? {} : { deadlineMs };
  switch (outcome) {
    case "confirmed":
      return {
        kind: "burned",
        txHash,
        explorerUrl,
        pollCircle: true,
      };
    case "failed":
      return {
        kind: "failed",
        txHash,
        explorerUrl,
        message: t("stellarForm.burnFailed"),
        pollCircle: false,
      };
    case "expired":
      return {
        kind: "not-sent",
        txHash,
        explorerUrl,
        message: t("stellarForm.burnExpired"),
        pollCircle: false,
      };
    case "unconfirmed":
      return {
        kind: "unconfirmed",
        txHash,
        explorerUrl,
        message: t("stellarForm.burnUnconfirmed"),
        ...deadline,
        pollCircle: false,
      };
    case "timeout":
      return {
        kind: "waiting-stellar",
        txHash,
        explorerUrl,
        statusText: t("stellarForm.waiting"),
        ...deadline,
        pollCircle: false,
      };
  }
}

export interface PollPendingStellarBurnOptions {
  /** Re-checks made since the time bound passed (or since the start, with no time bound). */
  round?: number;
  maxRounds?: number;
  /** The signed transaction's upper time bound, ms since epoch (`submitBridge`'s `maxTimeMs`). */
  deadlineMs?: number;
  nowMs?: number;
}

/**
 * Re-checks Horizon when a burn stays in `waiting-stellar` after the initial wait timed out,
 * returning the updated receipt state so late confirmations start Circle polling and late
 * failures surface.
 *
 * "Not sent" needs proof: Horizon answering 404 after the transaction's own time bound (plus
 * `HORIZON_INGEST_GRACE_MS`). Before the bound passes the burn can still land, so it keeps
 * waiting. If Horizon cannot be reached or keeps erroring, nothing is proven either way, and once
 * the rounds run out the burn is `unconfirmed`: the hash stays up and the form stays locked.
 */
export async function pollPendingStellarBurn(
  horizonConfig: Pick<BridgeChainConfig, "horizonUrl">,
  txHash: string,
  networkPassphrase?: string,
  waitFn: typeof waitForTx = waitForTx,
  options?: PollPendingStellarBurnOptions,
): Promise<StellarBurnReceiptState> {
  try {
    await waitFn(horizonConfig, txHash, 15_000, 3_000);
    return mapStellarBurnResult("confirmed", txHash, networkPassphrase);
  } catch (err) {
    const outcome = classifyStellarWaitError(err);
    if (outcome === "failed") {
      reportError("stellar burn failed on chain", err);
      return mapStellarBurnResult("failed", txHash, networkPassphrase);
    }
    const deadlineMs = options?.deadlineMs;
    const settledAtMs = deadlineMs === undefined ? undefined : deadlineMs + HORIZON_INGEST_GRACE_MS;
    if (
      settledAtMs !== undefined &&
      err instanceof StellarTxNotFoundError &&
      err.lastNotFoundAtMs >= settledAtMs
    ) {
      return mapStellarBurnResult("expired", txHash, networkPassphrase);
    }
    if (settledAtMs !== undefined && (options?.nowMs ?? Date.now()) < settledAtMs) {
      return mapStellarBurnResult("timeout", txHash, networkPassphrase, deadlineMs);
    }
    const maxRounds = options?.maxRounds ?? STELLAR_RECHECK_MAX_ROUNDS;
    if (options?.round !== undefined && options.round >= maxRounds) {
      return mapStellarBurnResult("unconfirmed", txHash, networkPassphrase, deadlineMs);
    }
    return mapStellarBurnResult("timeout", txHash, networkPassphrase, deadlineMs);
  }
}

/**
 * The Circle fee a transfer to a claim-only chain signs: none. Circle quotes 0 for a Standard burn
 * from Stellar to Sui (Iris `fees/27/8`, 2026-11-20), and nobody is paid to deliver it.
 */
const CLAIM_ONLY_FEE: MaxFeeChoice = { ok: true, maxFee: 0n };

/** The receipt for a chain Circle does not deliver to: it ends at `/claim`, by design. */
const CLAIM_ONLY_RECEIPT: MessageKey = "stellarForm.suiClaimIntro";

/** The receipt when Xebra finishes the Sui side and pays its gas (the box on the Sui panel). */
const SUI_RELAYED_RECEIPT: MessageKey = "stellarForm.suiRelayedIntro";

/** Which kind of address a destination takes, for the recipient field and the wallet button. */
function addressFamily(id: DestinationId): "solana" | "sui" | "evm" {
  return id === "solana" || id === "sui" ? id : "evm";
}

/**
 * Whether the contract's chosen path fits the destination. A delivered chain must be forwarded (a
 * burn nobody delivers is not offered); a claim-only chain must not be (Circle would refuse the
 * forward, and the transfer would sit unminted with the fee spent on a delivery that never comes).
 */
function pathProblem(forwarded: boolean, claimOnly: boolean, name: string): string | null {
  if (claimOnly && forwarded) {
    return t("stellarForm.pathForwarded", undefined, { chain: name });
  }
  if (!claimOnly && !forwarded) {
    return t("stellarForm.pathNotForwarded", undefined, { chain: name });
  }
  return null;
}

/**
 * What a failed Stellar send shows. The app's own refusals (`BridgeSubmitError`: humanized contract
 * errors, rejected-transaction explanations) are never text-matched, so a diagnostic log that
 * happens to contain "denied" stays an alarm; a raw Soroban log goes behind "Technical details".
 * Everything else is a wallet or transport failure, read by `describeError`.
 */
function stellarSubmitError(err: unknown, ctx: ErrorContext): UserError {
  if (err instanceof BridgeSubmitError) {
    const title = t("stellarForm.refusedTitle");
    if (isReadable(err.message)) return messageError(err.message, { title });
    return {
      ...messageError(t("stellarForm.refusedBody"), {
        title,
      }),
      detail: err.message,
    };
  }
  return describeError(err, ctx);
}

/** The USDC a Veil spending account is read for: the token the form sends. */
function spendingUsdc(config: BridgeChainConfig, owner: string) {
  return {
    sacAddress: config.usdcSacAddress,
    networkPassphrase: config.networkPassphrase,
    balance: () => getUsdcBalance(config, owner),
  };
}

/** One transfer, checked and priced, ready to sign. `key` names what was checked. */
interface PreparedSend {
  /** Whose USDC the checks were run for: the connected address, or Veil's spending account. */
  user: string;
  amount: bigint;
  mintRecipient: Uint8Array;
  recipientOwner: Uint8Array | null;
  recipientNeedsAccount: boolean;
  maxFee: bigint;
  minFinalityThreshold: number;
  ttlSeconds: number;
  maxWrapperFee: bigint;
  relayed: boolean;
  key: string;
}

export function StellarBridgeForm({
  sourcePicker,
  onBusyChange,
  prefill,
  to,
  onToChange,
  onOptions,
}: {
  /** The To tile's pick on the send screen; the form's own picker is hidden while it is given. */
  to?: string;
  onToChange?: (id: string) => void;
  onOptions?: (ids: readonly string[]) => void;
  /** The "Send from" control, owned by the screen because it chooses which form this is. */
  sourcePicker?: React.ReactNode;
  /** True while a transfer is being signed or its receipt is on show. */
  onBusyChange?: (busy: boolean) => void;
  /** What a link asked to have filled in. Applied once; never submits. */
  prefill?: DeepLink | null;
} = {}) {
  // Wallets live in <WalletProvider>: Stellar signs and pays; a Solana or EVM wallet can fill in the
  // recipient. Only the Stellar connection is the sender.
  const { connections, stellarKit: kit, open: openWallets } = useWallets();
  const address = connections.stellar?.address ?? null;
  // Deliberately small. This is mainnet: the field's default is the amount someone will send
  // if they don't think about it. Five sits above the smallest transfer each destination takes at
  // today's delivery fees (see `routeMinimum` below), so a first transfer can still be small.
  const [amountInput, setAmountInput] = useState("5");
  const [destination, setDestination] = useState("");
  const [destId, setDestId] = useState<DestinationId>(() =>
    firstTo<DestinationId>(
      to,
      [
        "solana",
        ...(env.arcEnabled ? (["arc"] as const) : []),
        ...env.stellarSendsTo,
        ...(env.stellarToSui ? (["sui"] as const) : []),
      ] as DestinationId[],
      "solana",
    ),
  );
  // Every destination the wrapper has committed, with its switches and caps. `undefined` while the
  // first read is out; `null` when it could not be read.
  const [domains, setDomains] = useState<Map<number, DomainForwardConfig> | null | undefined>(
    undefined,
  );
  // What the receipt describes. Fixed at the moment of signing, so switching the picker
  // afterwards cannot rewrite where an already-burned transfer says it is going.
  const [sentTo, setSentTo] = useState<DestinationId>("solana");
  // Xebra's Sui relayer: whether this deployment runs it, whether the person ticked the box, and
  // whether the transfer on the receipt was sent with it.
  const [suiRelayOffered, setSuiRelayOffered] = useState(false);
  // On by default: Xebra pays the Sui gas unless the person unticks it (owner, 2026-12-14: people
  // who did not see the box should not be left to claim it themselves).
  const [paySuiGas, setPaySuiGas] = useState(true);
  const [sentRelayed, setSentRelayed] = useState(false);
  const [quote, setQuote] = useState<BridgeQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Veil only: a transfer that passed its checks, waiting for the click that opens Veil.
  const [veilReady, setVeilReady] = useState<(PreparedSend & { at: number }) | null>(null);
  // Veil only: the background checks. Running now; the last that stopped a transfer, and why.
  const [veilChecking, setVeilChecking] = useState(false);
  const [veilFailed, setVeilFailed] = useState<{ key: string; at: number } | null>(null);
  const [veilCheckError, setVeilCheckError] = useState<UserError | null>(null);
  const [veilRecheck, setVeilRecheck] = useState(0);
  const pageVisible = usePageVisible();
  const [step, setStep] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<UserError | null>(null);
  const [burnReceipt, setBurnReceipt] = useState<StellarBurnReceiptState | null>(null);
  // False when the browser would not save the transfer: the receipt then asks the person to keep
  // the hash themselves, because a refresh would lose it.
  const [saved, setSaved] = useState(true);
  // Set when a saved transfer comes back on screen, so Horizon is asked at once instead of after
  // the usual pause.
  const recheckNow = useRef(false);
  const txHash =
    // An unconfirmed burn may have landed, so it keeps the form locked like a pending one.
    burnReceipt &&
    (burnReceipt.kind === "burned" ||
      burnReceipt.kind === "waiting-stellar" ||
      burnReceipt.kind === "unconfirmed")
      ? burnReceipt.txHash
      : null;
  const confirmedTxHash = burnReceipt?.kind === "burned" ? burnReceipt.txHash : null;
  // Circle's own account of the transfer. `null` until the first answer.
  const [delivery, setDelivery] = useState<DeliveryView | null>(null);
  /** The review screen, between Continue and paying. */
  const [reviewing, setReviewing] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);
  const [stalled, setStalled] = useState(false);
  // Whether Circle looks able to carry a transfer right now. `null` means not checked or the check
  // could not run — which must never block anyone.
  const [healthState, setHealthState] = useState<{
    key: string;
    value: CircleHealth | null;
  } | null>(null);
  // The wrapper's fee and floor, which set how small a transfer to this destination can be.
  const [feeParams, setFeeParams] = useState<FeeParams | null>(null);
  const [recipient, setRecipient] = useState<RecipientResolution | null>(null);
  // Whose balance it is travels with it, so switching which balance Veil sends never shows the
  // other one's number.
  const [balanceRead, setBalance] = useState<{ owner: string; value: bigint } | null>(null);
  // Veil only: which of its two balances to send, and the spending address field, per wallet.
  const [veilChoice, setVeilChoice] = useState<(VeilSpendingChoice & { wallet: string }) | null>(
    null,
  );
  const [veilSecretPasted, setVeilSecretPasted] = useState(false);
  const [spendingRead, setSpendingRead] = useState<{
    address: string;
    account: SpendingAccount;
  } | null>(null);
  const [resolving, setResolving] = useState(false);
  // Veil's window closed with no hash, and the balance is being watched before saying what happened.
  const [veilWatching, setVeilWatching] = useState(false);

  const busy = submitting || Boolean(txHash);
  useEffect(() => {
    onBusyChange?.(busy);
    return () => onBusyChange?.(false);
  }, [busy, onBusyChange]);

  const dest = useMemo(() => stellarDestination(destId), [destId]);
  const destinations = useMemo(
    () =>
      stellarDestinations({
        arcEnabled: env.arcEnabled,
        sendsTo: env.stellarSendsTo,
        committed: domains ? new Set(domains.keys()) : null,
        sui: env.stellarToSui,
      }),
    [domains],
  );

  // A link's fields go in once. The destination waits for the contract's first answer, because an
  // EVM chain is only on offer once its domain is committed; a chain that is not on offer is
  // skipped, and so are the amount and recipient written for it.
  const prefillApplied = useRef(false);
  useEffect(() => {
    if (!prefill || prefillApplied.current) return;
    if (prefill.to && domains === undefined) return;
    prefillApplied.current = true;
    const fields = linkFields(
      prefill,
      destinations.map((d) => d.id),
    );
    if (fields.to) setDestId(fields.to);
    if (fields.amount) setAmountInput(fields.amount);
    if (fields.recipient) setDestination(fields.recipient);
  }, [prefill, domains, destinations]);

  // A transfer this browser was following comes back on screen after a refresh or a closed tab. It
  // re-enters as "waiting for Stellar", so the same Horizon check that follows a fresh burn decides
  // what it is now, and a confirmed burn goes on to Circle's delivery tracking from there. A saved
  // transfer wins over a link's prefill: the money already moving matters more than a new form.
  useEffect(() => {
    const r = recallStellarTransfer();
    if (!r) return;
    prefillApplied.current = true;
    setSentTo(r.to);
    // A relayed Sui transfer is only finished while the page keeps asking the relayer.
    setSentRelayed(r.relayed === true);
    setDestId(r.to);
    setDestination(r.recipient);
    recheckNow.current = true;
    setBurnReceipt(
      mapStellarBurnResult("timeout", r.tx, env.stellarNetworkPassphrase, r.deadlineMs),
    );
  }, []);

  // Always present. With no wrapper configured, `wrapperContractId` is null and nothing can be
  // sent: there is no direct path around the wrapper (see `lib/cctp-bridge.ts`).
  const wrapper = useMemo(
    () => ({
      wrapperContractId: env.cctpWrapperContractId,
      sorobanRpcUrl: env.sorobanRpcUrl,
      networkPassphrase: env.stellarNetworkPassphrase,
    }),
    [],
  );
  const config: BridgeChainConfig = useMemo(
    () => ({
      ...wrapper,
      horizonUrl: env.horizonUrl,
      cctpTokenMessengerId: env.cctpTokenMessengerId,
      usdcSacAddress: env.usdcSacAddress,
      destinationDomain: dest.domain,
    }),
    [wrapper, dest.domain],
  );

  // This destination's forwarding switches and caps: the contract's, lowered to the chain table's
  // ceiling where that is tighter. Null until read, and when the contract does not send there.
  const committedCfg = domains?.get(dest.domain) ?? null;
  const domainCfg = useMemo(
    () => committedCfg && withTableCeiling(committedCfg, dest.evm?.maxForwardFeeUnits ?? null),
    [committedCfg, dest.evm],
  );
  // Said, never waited on: a destination the contract does not have, or a contract that could not
  // be read, is a sentence on the screen and a disabled button.
  const domainProblem = !isCctpRailConfigured
    ? null
    : domains === null
      ? t("stellarForm.settingsUnread")
      : domains !== undefined && !committedCfg
        ? t("stellarForm.notCommitted", undefined, { chain: dest.name })
        : null;

  const amount = useMemo(() => {
    try {
      return parseUsdc(amountInput);
    } catch {
      return null;
    }
  }, [amountInput]);

  const amountError = useMemo(() => {
    if (amountInput.trim() === "") return null;
    try {
      const parsed = parseUsdc(amountInput);
      return parsed <= 0n ? t("form.amountZero") : null;
    } catch {
      return friendlyAmountError(amountInput, 7);
    }
  }, [amountInput]);

  // A Sui recipient may be a SuiNS name. `target` is what gets checked, shown, signed and saved.
  const sui = useSuiRecipient(destination, destId === "sui");
  const target = sui.name ? sui.address : destination;
  const destinationCheck = useMemo(() => dest.checkAddress(target), [dest, target]);

  /**
   * Whether the destination has no USDC account yet.
   *
   * It is a *price*, not a blocker: Circle creates the account during delivery and its fee for that
   * (about twice the ordinary one) is inside the single fee the user is shown. One transaction, no
   * second step.
   *
   * Only Solana has the concept. An Arc mint credits an ERC-20 balance and creates nothing.
   */
  const recipientNeedsAccount = dest.needsAccountResolution && recipient?.status === "missing";
  // A failed or unfinished lookup is not "has an account". Pricing as if it did would quote the
  // cheaper delivery and then have Circle's forward fall short on a wallet that needs the account
  // opened, so an unverified recipient blocks the transfer instead of guessing.
  const recipientUnverified =
    dest.needsAccountResolution &&
    destinationCheck.ok &&
    (resolving || !recipient || recipient.status === "unknown");

  // Circle's fee quote depends on whether it also has to open an account, so a health reading only
  // counts for the flavour it was taken for.
  const healthKey = `${dest.domain}:${recipientNeedsAccount}`;
  const health = healthState?.key === healthKey ? healthState.value : null;
  const healthUnavailable = healthState?.key === healthKey && healthState.value === null;

  // Which destinations the contract sends to, with their switches and caps. Needs no wallet, so the
  // picker is right before anyone connects; re-read every minute so a chain committed, switched off
  // or removed while the page is open shows up without a reload.
  useEffect(() => {
    let cancelled = false;
    const read = () =>
      getWrapperDomains(wrapper)
        .then((d) => {
          if (!cancelled) setDomains(d);
        })
        .catch(() => {
          if (!cancelled) setDomains(null);
        });
    void read();
    const timer = setInterval(read, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [wrapper]);

  // The wrapper's fee and floor.
  useEffect(() => {
    if (!address) {
      setFeeParams(null);
      return;
    }
    let cancelled = false;
    getWrapperFeeParams(config, address)
      .then((p) => {
        if (!cancelled) setFeeParams(p);
      })
      .catch(() => {
        if (!cancelled) setFeeParams(null);
      });
    return () => {
      cancelled = true;
    };
  }, [config, address]);

  // The delivery fee this transfer will sign: Circle's live `high` quote at 1.0x, checked against the
  // contract's caps and switches. `null` until both are known.
  const feeChoice = useMemo(
    () =>
      dest.claimOnly
        ? CLAIM_ONLY_FEE
        : health?.quote && domainCfg
          ? chooseMaxFee({
              quote: health.quote,
              needsAccount: recipientNeedsAccount,
              cfg: domainCfg,
              destinationName: dest.name,
            })
          : null,
    [health, domainCfg, recipientNeedsAccount, dest.name, dest.claimOnly],
  );
  const maxFee = feeChoice?.ok ? feeChoice.maxFee : null;
  const feeRefusal = feeChoice && !feeChoice.ok ? feeChoice.reason : null;

  // The contract refuses a delivery fee above a tenth of what is burned, so the smallest transfer depends on
  // the route: about 1 USDC to Arc, nearer 2 to an existing Solana account, nearer 4 to a new one. Say so
  // before the person signs, instead of surfacing the contract's error code.
  const routeMinimum =
    maxFee !== null && feeParams && !dest.claimOnly
      ? minimumForwardedAmount(maxFee, feeParams)
      : null;
  const routeMinimumProblem =
    routeMinimum !== null &&
    maxFee !== null &&
    amount !== null &&
    amount > 0n &&
    amount < routeMinimum
      ? t("stellarForm.minimum", undefined, {
          chain: dest.name,
          minimum: formatUsdc(suggestedMinimum(routeMinimum)),
          fee: formatUsdc(maxFee),
        })
      : null;
  // Veil moves at most 1,000 USDC in one request; Freighter and LOBSTR keep the contract's own cap.
  const sendsWithVeil = connections.stellar?.walletKey === VEIL_WALLET_KEY;
  useEffect(() => {
    setVeilSecretPasted(false);
    setVeilChoice(
      sendsWithVeil && address ? { wallet: address, ...recallVeilSpending(address) } : null,
    );
  }, [sendsWithVeil, address]);
  const choice = veilChoice?.wallet === address ? veilChoice : null;
  const veilSource = choice?.source ?? "wallet";
  const spendingInput = parseSpendingAddress(choice?.address ?? "");
  // Whose USDC the transfer spends. The connected address, unless Veil is connected and the person
  // chose its spending account; null until that account's address is given.
  const spendFrom = veilSpendFrom({
    sendsWithVeil,
    wallet: address,
    source: veilSource,
    spending: spendingInput.address,
  });
  const fromSpending = sendsWithVeil && veilSource === "spending";
  const balance = balanceRead && balanceRead.owner === spendFrom ? balanceRead.value : null;
  const spendingAccount =
    fromSpending && spendingRead && spendingRead.address === spendFrom
      ? spendingRead.account
      : null;
  const spendingProblem = spendingAccount ? spendingAccountProblem(spendingAccount) : null;
  const spendingMissing = spendingAccount?.exists === false;

  function chooseVeilSpending(next: Partial<VeilSpendingChoice>) {
    if (!address) return;
    const merged = { source: veilSource, address: choice?.address ?? "", ...next };
    setVeilChoice({ wallet: address, ...merged });
    setSubmitError(null);
    // Half an address typed over a good one must not forget the good one.
    const usable = merged.address === "" || parseSpendingAddress(merged.address).address !== null;
    rememberVeilSpending(address, {
      source: merged.source,
      address: usable ? merged.address.trim() : recallVeilSpending(address).address,
    });
  }

  function typeSpendingAddress(value: string) {
    // A secret key is dropped at once: never kept in the field, in storage or in a request.
    const secret = isSecretKey(value);
    setVeilSecretPasted(secret);
    chooseVeilSpending({ address: secret ? "" : value });
  }

  // The spending account: does it exist, hold USDC and have XLM for the fee. Asked again every
  // while, so money added or spent in Veil shows here without a reload. A failed read says nothing:
  // an account that could not be read must not look empty.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reread after a completed transfer.
  useEffect(() => {
    if (!fromSpending || !spendFrom || !pageVisible) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const read = () => {
      readSpendingAccount(config.horizonUrl, spendFrom, spendingUsdc(config, spendFrom))
        .then((account) => {
          if (cancelled) return;
          setSpendingRead({ address: spendFrom, account });
          if (account.usdc !== null) setBalance({ owner: spendFrom, value: account.usdc });
        })
        .catch((err: unknown) => {
          reportError("reading the spending account failed", err);
        })
        .finally(() => {
          if (!cancelled) timer = setTimeout(read, 15_000);
        });
    };
    read();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [config, fromSpending, spendFrom, pageVisible, txHash]);

  const amountProblem =
    amountError ?? (sendsWithVeil ? veilAmountProblem(amount) : null) ?? routeMinimumProblem;
  const amountShown = useDebouncedAmountError(amountInput, amountProblem, amount === null);

  // Quote is debounced: every keystroke would otherwise be a Soroban simulation.
  useEffect(() => {
    if (!spendFrom || !amount || amount <= 0n) {
      setQuote(null);
      setQuoteError(null);
      return;
    }
    if (feeRefusal) {
      setQuote(null);
      setQuoteError(feeRefusal);
      return;
    }
    if (routeMinimumProblem || spendingMissing) {
      // Explained under the amount or the spending address; pricing it would only produce the
      // contract's refusal, or "account not found" from a simulation that needs the account.
      setQuote(null);
      setQuoteError(null);
      return;
    }
    if (maxFee === null) {
      // Still waiting on Circle's fee or the contract's caps. Not an error unless the fee service
      // has answered that it cannot be read.
      setQuote(null);
      setQuoteError(healthUnavailable ? t("form.noDeliveryFee") : null);
      return;
    }
    let cancelled = false;
    setQuoting(true);
    const timer = setTimeout(() => {
      quoteBridge(config, spendFrom, amount, recipientNeedsAccount, maxFee)
        .then((result) => {
          if (cancelled) return;
          // A transfer the contract would not forward is a burn nobody delivers; it is not offered.
          // Except where nobody ever delivers (Sui): there the contract must *not* forward.
          const problem = pathProblem(result.forwarded, dest.claimOnly, dest.name);
          if (problem) {
            setQuote(null);
            setQuoteError(problem);
            return;
          }
          setQuote(result);
          setQuoteError(null);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setQuote(null);
          setQuoteError(reportError("quote failed", err));
        })
        .finally(() => {
          if (!cancelled) setQuoting(false);
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      setQuoting(false);
    };
    // `recipientNeedsAccount` and `maxFee` are dependencies, not just arguments: both change the
    // price. Without them the user would be shown a quote taken before the answer was known and then
    // charged a different amount — which the contract rejects via `max_wrapper_fee`, so it would
    // surface as an unexplained failure at signing.
  }, [
    config,
    spendFrom,
    spendingMissing,
    amount,
    recipientNeedsAccount,
    maxFee,
    feeRefusal,
    healthUnavailable,
    routeMinimumProblem,
    dest.name,
    dest.claimOnly,
  ]);

  // When initial confirmation timed out, keep polling Horizon until the transaction's time bound
  // passes so a burn that lands late promotes to `burned` (starting Circle delivery tracking),
  // while one that never lands stops and unlocks the form as not sent.
  useEffect(() => {
    if (burnReceipt?.kind !== "waiting-stellar") return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let round = 0;
    // The signed transaction's own time bound, never a constant that could drift from it.
    const { deadlineMs } = burnReceipt;
    const horizonUrl = config.horizonUrl;

    const recheck = async () => {
      // Rounds count only once the bound has passed: until then the burn can still land.
      if (deadlineMs === undefined || Date.now() >= deadlineMs + HORIZON_INGEST_GRACE_MS) {
        round += 1;
      }
      const next = await pollPendingStellarBurn(
        { horizonUrl },
        burnReceipt.txHash,
        env.stellarNetworkPassphrase,
        waitForTx,
        {
          round,
          maxRounds: STELLAR_RECHECK_MAX_ROUNDS,
          ...(deadlineMs === undefined ? {} : { deadlineMs }),
        },
      );
      if (cancelled) return;
      if (next.kind !== "waiting-stellar") {
        setBurnReceipt(next);
        if (next.kind === "failed" || next.kind === "not-sent") rememberStellarTransfer(null);
        if (next.kind === "burned" && address) {
          // Listed once the burn is on chain: only an address actually sent to counts as
          // "sent before", and only a transfer that left shows under Recent transfers.
          noteSent({
            tx: burnReceipt.txHash,
            from: "stellar",
            to: sentTo,
            sender: address,
            receiver: destination.trim(),
            amount: null,
            at: Date.now(),
            href: `/claim?tx=${encodeURIComponent(burnReceipt.txHash)}`,
          });
        }
        return;
      }
      timer = setTimeout(recheck, 5_000);
    };

    timer = setTimeout(recheck, recheckNow.current ? 0 : 5_000);
    recheckNow.current = false;
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [burnReceipt, config.horizonUrl, sentTo, destination, address]);

  // Poll until Circle reports an outcome.
  //
  // Without this the receipt could only ever say "waiting", with nothing to end it — a spinner
  // that never resolves, which is a worse thing to show someone than a wrong error. It asks every
  // five seconds for the first two minutes and every fifteen after that, and stops as soon as
  // Circle reports the transfer delivered, failed, or claimable. The server budgets and caches
  // these lookups, so a long wait costs Circle's rate limit almost nothing.
  useEffect(() => {
    if (!confirmedTxHash) {
      setDelivery(null);
      setPollError(null);
      setStalled(false);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let consecutiveFailures = 0;
    const startedAt = Date.now();

    const poll = async () => {
      // Sui with the box ticked: asking the relayer is also what makes it finish the transfer.
      const result = sentRelayed
        ? await relayToSui(confirmedTxHash)
        : await getDelivery(confirmedTxHash);
      if (cancelled) return;

      if (result.status === "known") {
        consecutiveFailures = 0;
        setPollError(null);
        setDelivery(result);
      } else {
        consecutiveFailures += 1;
        if (consecutiveFailures >= CONSECUTIVE_POLL_FAILURES_THRESHOLD) {
          setPollError(t("form.cantReach"));
        }
        setDelivery(result);
      }

      // Delivered is the end: nothing left to come back for. Failed and claimable stay saved, since
      // those still need the owner to finish them at `/claim`.
      if (result.status === "known" && result.state === "delivered") {
        rememberStellarTransfer(null);
        noteArrived(confirmedTxHash);
      }

      const settled =
        result.status === "known" &&
        (result.state === "delivered" || result.state === "failed" || result.state === "claimable");

      if (settled) return;

      const waited = Date.now() - startedAt;
      if (waited >= POLL_CAP_MS) {
        setStalled(true);
        return;
      }

      const delay =
        consecutiveFailures >= CONSECUTIVE_POLL_FAILURES_THRESHOLD
          ? POLL_BACKOFF_MS
          : waited < 120_000
            ? 5_000
            : 15_000;
      timer = setTimeout(poll, delay);
    };
    void poll();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [confirmedTxHash, sentRelayed]);

  // Whether to offer "Pay the Sui network fee for me": only where the relayer runs.
  useEffect(() => {
    if (!dest.claimOnly) return;
    let cancelled = false;
    void suiRelayAvailable().then((on) => {
      if (!cancelled) setSuiRelayOffered(on);
    });
    return () => {
      cancelled = true;
    };
  }, [dest.claimOnly]);

  // Ask whether Circle can carry this transfer before anyone is invited to sign it.
  //
  // A burn made while Circle is down is USDC the owner has to claim by hand, paying gas on a chain
  // they may hold nothing on. Declining to start is free. Re-checked every minute while the page is
  // open, and again immediately before signing.
  useEffect(() => {
    // Circle does not deliver to a claim-only chain, so there is no delivery to check on.
    if (dest.claimOnly) return;
    let cancelled = false;
    const key = `${dest.domain}:${recipientNeedsAccount}`;
    const check = () =>
      getRouteHealth(STELLAR_CCTP_DOMAIN, dest.domain, recipientNeedsAccount).then((h) => {
        if (!cancelled) setHealthState({ key, value: h });
      });
    void check();
    const timer = setInterval(check, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [dest.domain, recipientNeedsAccount, dest.claimOnly]);

  // Read the wallet's USDC once it is connected.
  //
  // Without this the app would prepare a transfer against an empty wallet and let the user reach
  // the signing prompt, where the failure arrives from inside the USDC contract as an opaque
  // error code. Knowing the balance turns that into a disabled button and a plain sentence.
  //
  // `txHash` is a dependency without being read: it is the signal that a transfer completed,
  // which is precisely when the balance on screen has gone stale.
  // biome-ignore lint/correctness/useExhaustiveDependencies: refetch after a completed transfer.
  useEffect(() => {
    if (!spendFrom) {
      setBalance(null);
      return;
    }
    let cancelled = false;
    getUsdcBalance(config, spendFrom)
      .then((b) => {
        if (!cancelled) setBalance({ owner: spendFrom, value: b });
      })
      .catch(() => {
        // A failed read must not look like a zero balance — that mistake has its own history in
        // this codebase. Leave it unknown and let the contract be the judge.
        if (!cancelled) setBalance(null);
      });
    return () => {
      cancelled = true;
    };
  }, [config, spendFrom, txHash]);

  // CCTP's mintRecipient on Solana is the TOKEN ACCOUNT, not the wallet. Resolve it as soon
  // as the typed address is valid, so the burn never carries a wallet address.
  useEffect(() => {
    if (!destinationCheck.ok || !dest.needsAccountResolution) {
      setRecipient(null);
      setResolving(false);
      return;
    }
    let cancelled = false;
    setResolving(true);
    resolveRecipient(destination.trim())
      .then((r) => {
        if (!cancelled) setRecipient(r);
      })
      .catch(() => {
        if (!cancelled) setRecipient(null);
      })
      .finally(() => {
        if (!cancelled) setResolving(false);
      });
    return () => {
      cancelled = true;
    };
  }, [destination, destinationCheck.ok, dest.needsAccountResolution]);

  // What the burn names as the recipient. Solana: the resolved USDC token account, never the
  // wallet. An EVM chain: the address itself, left-padded — an EVM mint credits the address directly.
  const mintRecipient = dest.needsAccountResolution
    ? (recipient?.tokenAccountBytes ?? null)
    : (destinationCheck.bytes ?? null);

  function chooseDestination(id: DestinationId) {
    if (id === destId) return;
    // Between EVM chains the address stays: the same key controls the same address on each, and
    // it is checked again against the new chain's own unsafe addresses. To or from Solana it is
    // cleared, because an address valid on one is never valid on the other, unless the address
    // itself asked for this chain ("Switch to …").
    const carried = takeCarriedAddress(id);
    if (carried) setDestination(carried);
    else if (addressFamily(id) !== addressFamily(destId)) setDestination("");
    setDestId(id);
    setSubmitError(null);
    setBurnReceipt((prev) => (prev?.kind === "failed" || prev?.kind === "not-sent" ? null : prev));
  }

  useRouteSync<DestinationId>({
    to,
    current: destId,
    options: destinations.map((d) => d.id),
    // Only once the contract was read: a failed read must not shrink the To list to one chain.
    ready: domains instanceof Map,
    locked: busy,
    apply: chooseDestination,
    onToChange,
    onOptions,
  });

  const connect = useCallback(
    () => openWallets(["stellar", "solana", "evm", "sui"]),
    [openWallets],
  );

  // Only a *known* shortfall blocks. An unread balance is not a zero balance.
  const shortfall =
    balance !== null && quote !== null && balance < quote.amount ? quote.amount - balance : null;

  // The whole balance: the fee comes out of the amount sent, and gas on Stellar is paid in XLM.
  // Null until the balance has been read, so Max is never offered on a guess.
  const maxInput = balance !== null && balance > 0n ? unitsToInput(balance, 7) : null;

  const ready =
    Boolean(kit && address && spendFrom && quote && destinationCheck.ok && isCctpRailConfigured) &&
    spendingProblem === null &&
    quote !== null &&
    pathProblem(quote.forwarded, dest.claimOnly, dest.name) === null &&
    shortfall === null &&
    health?.status !== "down" &&
    mintRecipient !== null &&
    domainProblem === null &&
    !recipientUnverified &&
    !submitting &&
    !quoting &&
    !resolving;

  // What the checks were run for. A change to any of it means checking again.
  const sendKey = [
    address,
    spendFrom,
    destId,
    target.trim(),
    amount,
    quote?.amount,
    quote?.fee,
    recipientNeedsAccount,
    dest.claimOnly && suiRelayOffered && paySuiGas,
  ].join("|");
  // The transfer on screen now, for a background check that finishes after it changed.
  const sendKeyRef = useRef(sendKey);
  // Which round of background checks is the latest, so a round that was given up on stays silent.
  const veilRunRef = useRef(0);
  sendKeyRef.current = sendKey;
  useEffect(() => {
    if (!veilReady) return;
    if (veilReady.key !== sendKey) {
      setVeilReady(null);
      return;
    }
    const left = veilReady.at + VEIL_CHECKS_VALID_MS - Date.now();
    const timer = setTimeout(() => setVeilReady(null), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [veilReady, sendKey]);

  const { at: lastActivityAt, touch: touchActivity } = useLastActivity(sendsWithVeil);
  // Checks stopped only because nobody has used the page for a while: the button offers a refresh
  // instead of saying it is checking while nothing runs.
  const veilPaused = veilChecksPausedForIdle({
    active: sendsWithVeil && ready && pageVisible && burnReceipt === null,
    running: veilChecking,
    key: sendKey,
    now: Date.now(),
    ready: veilReady,
    failed: veilFailed,
    lastActivityAt,
  });
  const veilButton = veilButtonState({
    ready: veilReady,
    key: sendKey,
    now: Date.now(),
    typedAmount: amount,
    sendAmount: quote?.amount ?? null,
    paused: veilPaused,
  });
  // A background check's reason for not sending, while Veil is connected and nothing else is shown.
  const shownError = submitError ?? (sendsWithVeil ? veilCheckError : null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a different transfer drops the old reason
  useEffect(() => setVeilCheckError(null), [sendKey]);

  // With Veil, the send-time checks run in the background while the form holds a transfer it would
  // send, and are refreshed before they expire, so the click can open Veil and send at once. Nothing
  // runs for other wallets, for an incomplete form, after sending, or while the tab is hidden.
  const veilChecksActive =
    sendsWithVeil && ready && pageVisible && burnReceipt === null && !veilChecking;
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on the schedule's inputs; veilRecheck asks for a check now
  useEffect(() => {
    const delay = veilCheckDelay({
      active: veilChecksActive,
      running: veilChecking,
      key: sendKey,
      now: Date.now(),
      ready: veilReady,
      failed: veilFailed,
      lastActivityAt,
    });
    if (delay === null) return;
    const timer = setTimeout(() => void runVeilChecks(), delay);
    return () => clearTimeout(timer);
  }, [veilChecksActive, veilChecking, sendKey, veilReady, veilFailed, veilRecheck, lastActivityAt]);

  async function runVeilChecks() {
    const key = sendKey;
    const startedAt = Date.now();
    // Anything this check learns is about `key`. If the transfer changed meanwhile, it is dropped.
    const current = () => sendKeyRef.current === key;
    // A round that took too long was given up on; whatever it reports later is not shown.
    const run = ++veilRunRef.current;
    let over = false;
    const live = () => current() && veilRunRef.current === run && !over;
    setVeilChecking(true);
    try {
      // Nobody pressed anything yet: say what stops this transfer, not that a send failed.
      const prepared = await withVeilCheckTimeout(
        checkBeforeSend((e) => {
          if (!live()) return;
          setVeilCheckError(
            e.title === t("userError.notSent.title")
              ? { ...e, title: t("stellarForm.cantSendNow") }
              : e,
          );
        }, true),
        VEIL_CHECK_TIMEOUT_MS,
      );
      if (!live()) return;
      if (prepared) {
        setVeilReady({ ...prepared, at: startedAt });
        setVeilFailed(null);
        setVeilCheckError(null);
      } else {
        setVeilFailed({ key, at: Date.now() });
      }
    } catch (err) {
      // The checks hung (a dropped connection can leave a request waiting for ever). Nothing was
      // sent, so say that, and the schedule tries again.
      reportError("background checks did not finish", err);
      if (live()) {
        setVeilCheckError(veilBackgroundCheckError(err));
        setVeilFailed({ key, at: Date.now() });
      }
      over = true;
    } finally {
      if (veilRunRef.current === run) setVeilChecking(false);
    }
  }

  /**
   * The checks run right before sending: the contract's switch and caps for this destination, then
   * Circle, then a fresh price at the fee about to be signed. Returns what to send, or null after
   * saying why nothing was sent.
   */
  async function checkBeforeSend(
    report: (e: UserError) => void = setSubmitError,
    background = false,
  ): Promise<PreparedSend | null> {
    if (!address || !spendFrom || !quote || !mintRecipient) return null;
    const stop = (text: string, opts?: { title?: string; steps?: string[] }) =>
      report(messageError(text, opts));
    try {
      // The checks the page already ran may be a minute old. Ask again now that the user has
      // committed, because this is the last moment declining costs nothing: the contract's switch
      // and caps for this destination, then Circle.
      let latestDomains: Map<number, DomainForwardConfig> | null;
      try {
        latestDomains = await getWrapperDomains(wrapper);
      } catch (err) {
        reportError("reading the wrapper's destinations failed", err);
        // In the background this is "couldn't check just now, trying again", not "send again".
        report(
          veilCheckStopError(
            background,
            err,
            messageError(t("stellarForm.bridgeUnread"), {
              title: t("stellarForm.bridgeUnreadTitle"),
              steps: [t("stellarForm.waitThenSend")],
            }),
          ),
        );
        return null;
      }
      // In the background only the Veil state changes: the page's own reads (every minute, and on
      // input) stay the only writers of what the form shows, so an old check can never overwrite
      // it after the transfer has changed.
      if (!background) setDomains(latestDomains);
      const latestCfg = latestDomains?.get(dest.domain);
      if (!latestCfg) {
        stop(t("stellarForm.chainOff", undefined, { chain: dest.name }), {
          title: t("stellarForm.chainOffTitle", undefined, { chain: dest.name }),
          steps: [t("stellarForm.chooseOther")],
        });
        return null;
      }
      if (fromSpending) {
        // Asked again at send time: the XLM or USDC may have been spent in Veil since.
        const account = await readSpendingAccount(
          config.horizonUrl,
          spendFrom,
          spendingUsdc(config, spendFrom),
        );
        const problem = spendingAccountProblem(account);
        if (problem) {
          stop(t("form.nothingSent", undefined, { reason: problem }), {
            title: t("stellarForm.spendingCantTitle"),
          });
          return null;
        }
      }
      let choice: MaxFeeChoice = CLAIM_ONLY_FEE;
      if (!dest.claimOnly) {
        const fresh = await getRouteHealth(STELLAR_CCTP_DOMAIN, dest.domain, recipientNeedsAccount);
        if (!background) setHealthState({ key: healthKey, value: fresh });
        if (fresh?.status === "down") {
          stop(
            `${t("stellarForm.circleCant", undefined, { chain: dest.name })} ${fresh.reasons[0] ?? ""}`.trim(),
            {
              title: t("stellarForm.circleCantTitle", undefined, { chain: dest.name }),
              steps: [t("stellarForm.tryLater")],
            },
          );
          return null;
        }
        // With no relay, a transfer signed without a live delivery fee is one nobody can deliver.
        if (!fresh?.quote) {
          report(
            veilCheckStopError(
              background,
              new Error(t("stellarForm.feeUnread")),
              messageError(t("stellarForm.noFeeNothingSent"), {
                title: t("stellarForm.noFeeTitle"),
                steps: [t("stellarForm.waitThenSend")],
              }),
            ),
          );
          return null;
        }
        choice = chooseMaxFee({
          quote: fresh.quote,
          needsAccount: recipientNeedsAccount,
          cfg: withTableCeiling(latestCfg, dest.evm?.maxForwardFeeUnits ?? null),
          destinationName: dest.name,
        });
      }
      if (!choice.ok) {
        stop(choice.reason);
        return null;
      }

      // Circle's fee drifts by a few percent over minutes. Price the transfer again at the fee about
      // to be signed, and if the total went up, stop and show it instead of signing a number the user
      // did not see. (The contract would refuse it anyway, via `max_wrapper_fee`, but as an error.)
      const latest = await quoteBridge(
        config,
        spendFrom,
        quote.amount,
        recipientNeedsAccount,
        choice.maxFee,
      );
      const problem = pathProblem(latest.forwarded, dest.claimOnly, dest.name);
      if (problem) {
        if (!background) setQuote(null);
        stop(t("form.nothingSent", undefined, { reason: problem }));
        return null;
      }
      if (latest.fee > quote.fee) {
        if (background) {
          // The page's own price catches up within a minute; the button waits until it has.
          stop(t("stellarForm.feeRising", undefined, { fee: formatUsdc(latest.fee) }), {
            title: t("stellarForm.feeRisingTitle"),
          });
          return null;
        }
        setQuote(latest);
        stop(
          t("stellarForm.feeMoved", undefined, {
            fee: formatUsdc(latest.fee),
            before: formatUsdc(quote.fee),
          }),
          { title: t("form.feeChanged") },
        );
        return null;
      }

      const send: PreparedSend = {
        user: spendFrom,
        amount: quote.amount,
        // Solana: the TOKEN ACCOUNT, never the wallet address. Circle enforces
        // recipient_token_account.key() == mint_recipient; a wallet address here strands the
        // transfer permanently. An EVM chain: the address itself.
        mintRecipient,
        // When Circle creates the account it needs the wallet that will own it. The contract cannot
        // check that `mintRecipient` is that wallet's token account (Soroban has no curve check), so
        // the derivation happens here and Circle enforces it.
        recipientOwner: recipientNeedsAccount ? (destinationCheck.bytes ?? null) : null,
        recipientNeedsAccount,
        maxFee: choice.maxFee,
        minFinalityThreshold: STANDARD_FINALITY_THRESHOLD,
        ttlSeconds: REQUEST_TTL_SECONDS,
        // Pin the fee the user was actually shown. If it moves between quote and signing, the
        // contract rejects rather than charging more than was displayed.
        maxWrapperFee: quote.fee,
        relayed: dest.claimOnly && suiRelayOffered && paySuiGas,
        key: sendKey,
      };
      return send;
    } catch (err) {
      reportError("checking the transfer failed", err);
      // Nobody pressed anything in the background, so nothing can have gone out.
      report(
        background
          ? veilBackgroundCheckError(err)
          : stellarSubmitError(err, {
              wallet: connections.stellar?.walletName,
              chain: "Stellar",
              feeToken: "XLM",
            }),
      );
      return null;
    }
  }

  function beginAttempt() {
    setSubmitting(true);
    setSentTo(destId);
    setSubmitError(null);
    setBurnReceipt(null);
    setPollError(null);
    setStalled(false);
  }

  async function bridge() {
    if (!kit || !address || !quote || !mintRecipient) return;
    if (sendsWithVeil) {
      // One click: the checks already ran in the background for exactly this transfer, so Veil opens
      // inside this click and gets the request within its 8 seconds.
      if (veilReady && veilChecksStillValid(veilReady, sendKey, Date.now())) {
        sendWithVeil(veilReady);
        return;
      }
      // Stale by the time of the click, or paused for idleness: check again rather than open Veil
      // and keep it waiting. The next click sends.
      setVeilReady(null);
      touchActivity();
      setVeilRecheck((n) => n + 1);
      return;
    }
    beginAttempt();
    const prepared = await checkBeforeSend();
    if (!prepared) {
      setSubmitting(false);
      return;
    }
    await sendPrepared(prepared, null);
  }

  function sendWithVeil(prepared: PreparedSend) {
    setVeilReady(null);
    // A background round still running would go on to say "Nothing has been sent" over the Veil
    // window that is about to wait for an approval. Retire it and clear what it said.
    veilRunRef.current++;
    setVeilChecking(false);
    setVeilCheckError(null);
    let veil: VeilSession;
    try {
      // In this click's task, or the browser blocks the window.
      veil = openVeilWindow(veilAppId(env.network));
    } catch (err) {
      setSubmitError(veilSendError(err));
      return;
    }
    beginAttempt();
    void sendPrepared(prepared, veil);
  }

  async function sendPrepared(prepared: PreparedSend, veil: VeilSession | null) {
    if (!kit || !address) return;
    const { relayed, key: _checkedFor, user, ...send } = prepared;
    setSentRelayed(relayed);
    // The wallet's USDC before Veil is asked, read alongside the request and not ahead of it, so the
    // 8 seconds Veil waits for the request are not spent here. If Veil's window closes with no
    // hash, the balance afterwards says whether the transfer went out.
    const balanceBefore: Promise<bigint | null> =
      veil && address
        ? withVeilCheckTimeout(getUsdcBalance(config, user), VEIL_BEFORE_READ_TIMEOUT_MS).then(
            (b) => b,
            () => null,
          )
        : Promise.resolve(null);
    try {
      // The wrapper approves and burns inside one invocation, so this is one signature.
      setStep(veil ? t("stellarForm.approveVeil") : t("form.confirmTransfer"));
      // Veil builds, signs and sends the call itself and answers with the hash; it is confirmed on
      // Stellar below exactly like a wallet-signed one.
      // With no wrapper configured, submitBridge refuses before anything is signed.
      const wrapperId = config.wrapperContractId;
      const { txHash: hash, maxTimeMs } =
        veil && wrapperId
          ? await submitBridgeWithVeil(veil, stellarRpc(config.sorobanRpcUrl), {
              ...send,
              wrapperContractId: wrapperId,
              user,
              wallet: address,
              destinationDomain: config.destinationDomain,
              network: env.network,
            }).then((r): { txHash: string; maxTimeMs?: number } => r)
          : await submitBridge(kit, { config, userAddress: address, ...send });
      // Saved before Stellar confirms it: a burn that lands while this tab waits, or after it is
      // closed, must still be on screen when the person comes back.
      setSaved(
        rememberStellarTransfer({
          tx: hash,
          to: destId,
          recipient: target.trim(),
          at: Date.now(),
          ...(maxTimeMs === undefined ? {} : { deadlineMs: maxTimeMs }),
          ...(relayed ? { relayed: true } : {}),
        }),
      );
      // Soroban `PENDING` only guarantees queueing. Wait for Horizon ledger confirmation before
      // handing the hash to Circle so an on-chain `FAILED` tx never sits at "Waiting for the check to finish".
      setStep(t("stellarForm.waiting"));
      let waitOutcome: StellarWaitOutcome = "confirmed";
      try {
        await waitForTx(config, hash);
      } catch (waitErr) {
        waitOutcome = classifyStellarWaitError(waitErr);
        if (waitOutcome === "failed") {
          reportError("stellar burn failed on chain", waitErr);
        }
      }
      const nextReceipt = mapStellarBurnResult(
        waitOutcome,
        hash,
        env.stellarNetworkPassphrase,
        maxTimeMs,
      );
      setBurnReceipt(nextReceipt);
      // Stellar refused it or it never went out: no USDC moved, so there is nothing to come back to.
      if (nextReceipt.kind === "failed" || nextReceipt.kind === "not-sent") {
        rememberStellarTransfer(null);
      }
      if (nextReceipt.kind === "burned") {
        // Listed once the burn is on chain, not when the field is filled: only an address actually
        // sent to counts as "sent before", and only a transfer that left shows under Recent transfers.
        noteSent({
          tx: hash,
          from: "stellar",
          to: destId,
          sender: address,
          receiver: target.trim(),
          amount: quote ? formatUsdc(quote.netBurned - quote.forwardFee) : null,
          at: Date.now(),
          href: `/claim?tx=${encodeURIComponent(hash)}`,
        });
      }
    } catch (err) {
      reportError("transfer failed", err);
      if (veil) {
        // Veil answers a failure its window showed with "closed", and a send that was in flight
        // looks the same. Read the balance to tell them apart.
        let money: VeilMoney | undefined;
        if (
          err instanceof VeilConnectError &&
          (err.code === "cancelled" || err.code === "refused")
        ) {
          setStep(t("stellarForm.checkingVeil"));
          setVeilWatching(true);
          money = await checkVeilMoney(
            () => getUsdcBalance(config, user),
            await balanceBefore,
            send.amount,
            { networkTime: () => veilNetworkTime(config.horizonUrl) },
          );
        }
        setSubmitError(veilSendError(err, money, { fromSpending: user !== address }));
        return;
      }
      setSubmitError(
        stellarSubmitError(err, {
          wallet: connections.stellar?.walletName,
          chain: "Stellar",
          feeToken: "XLM",
        }),
      );
    } finally {
      // Nothing more is asked of Veil: a window still open after an early stop would only wait.
      veil?.close();
      setSubmitting(false);
      setStep(null);
      setVeilWatching(false);
    }
  }

  // Clears the receipt for a new transfer. The address and amount stay, so sending the same again is
  // one click. Only offered once the burn is confirmed on Stellar: before that the form stays locked,
  // because a second send could move the USDC twice.
  function startOver() {
    rememberStellarTransfer(null);
    setReviewing(false);
    setVeilReady(null);
    setSaved(true);
    setBurnReceipt(null);
    setDelivery(null);
    setPollError(null);
    setStalled(false);
    setSubmitError(null);
  }

  const delivered = delivery?.status === "known" && delivery.state === "delivered";

  return (
    <>
      <h2 id="bridge-heading" className="sr-only">
        {t("form.heading", undefined, { from: "Stellar", to: dest.name })}
      </h2>

      {/* The From and To tiles show the route when the send screen gives them. */}
      {to === undefined && (
        <>
          <div className="px-5 py-5 sm:px-6">
            <RouteTrack
              from="stellar"
              to={destId}
              active={submitting}
              fromDetail={
                spendFrom ? (
                  <span className="tabular font-mono">
                    {spendFrom.slice(0, 4)}…{spendFrom.slice(-4)}
                  </span>
                ) : address ? (
                  t("stellarForm.noSpendingAddress")
                ) : (
                  t("form.noWallet")
                )
              }
              toDetail={destinationCheck.ok ? t("form.addressOk") : t("form.nativeUsdc")}
            />
          </div>

          <StripeRule />
        </>
      )}

      <SendBody>
        {burnReceipt?.kind === "burned" ? (
          delivered ? (
            <DonePass
              from="stellar"
              to={sentTo}
              address={target.trim()}
              got={{ amount: quote ? formatUsdc(quote.netBurned - quote.forwardFee) : "—" }}
              paid={
                quote ? t("send.usdcAmount", undefined, { amount: formatUsdc(quote.amount) }) : "—"
              }
              fees={
                quote ? t("send.usdcAmount", undefined, { amount: formatUsdc(quote.fee) }) : "—"
              }
              date={today()}
              onAgain={startOver}
              share={{
                text: t("form.shareText", undefined, {
                  from: "Stellar",
                  to: stellarDestination(sentTo).name,
                }),
                url: burnReceipt.explorerUrl,
              }}
              details={[
                <a key="tx" href={burnReceipt.explorerUrl} target="_blank" rel="noreferrer">
                  {t("form.chainTransaction", undefined, {
                    chain: "Stellar",
                    hash: `${burnReceipt.txHash.slice(0, 6)}…${burnReceipt.txHash.slice(-4)}`,
                  })}
                </a>,
              ]}
            />
          ) : (
            <MovingScreen
              lede={
                stellarDestination(sentTo).claimOnly
                  ? t(sentRelayed ? SUI_RELAYED_RECEIPT : CLAIM_ONLY_RECEIPT)
                  : t("form.circleMovesRest", undefined, { chain: stellarDestination(sentTo).name })
              }
              steps={[
                t("moving.approve"),
                t("receipt.step.leaves", undefined, { chain: "Stellar" }),
                CHECK_STEP,
                t("moving.receive"),
              ]}
              done={delivery?.status === "known" && delivery.state === "forwarding" ? 3 : 2}
              nowLine={
                delivery?.status === "known" && delivery.state === "forwarding"
                  ? t("form.delivering", undefined, { chain: stellarDestination(sentTo).name })
                  : CHECK_PENDING
              }
              stuck={rich("stellarForm.stuck", {
                claim: (
                  <a href={`/claim?tx=${encodeURIComponent(burnReceipt.txHash)}`}>
                    {t("form.claimPage")}
                  </a>
                ),
              })}
            >
              {pollError && !stalled && (
                <Notice tone="alarm" title={pollError} className="mt-3">
                  {t("form.cantReachBody", undefined, { chain: stellarDestination(sentTo).name })}
                </Notice>
              )}
              {stalled && (
                <Notice tone="info" title={t("form.stillWaiting")} className="mt-3">
                  <p>
                    {delivery?.status === "known" && delivery.state === "forwarding"
                      ? t("form.deliveringSentence", undefined, {
                          chain: stellarDestination(sentTo).name,
                        })
                      : `${CHECK_PENDING}.`}
                  </p>
                  <p className="mt-1.5">
                    {rich("form.track", {
                      claim: (
                        <a
                          href={`/claim?tx=${encodeURIComponent(burnReceipt.txHash)}`}
                          className="underline underline-offset-2 hover:text-bone"
                        >
                          {t("form.claimPage")}
                        </a>
                      ),
                    })}
                  </p>
                </Notice>
              )}
              <div className="mt-3 text-center">
                {!delivered &&
                  (saved ? (
                    <p className="max-w-[18rem] text-xs leading-relaxed text-bone/35">
                      {t("stellarForm.safeToClose")}
                    </p>
                  ) : (
                    <p className="max-w-[20rem] text-xs leading-relaxed text-bone/45">
                      {rich("stellarForm.notSaved", {
                        hash: (
                          <span className="tabular font-mono text-bone/70">
                            {burnReceipt.txHash.slice(0, 6)}...{burnReceipt.txHash.slice(-4)}
                          </span>
                        ),
                        copy: (
                          <CopyButton
                            value={burnReceipt.txHash}
                            label={t("form.transactionHash")}
                          />
                        ),
                      })}
                    </p>
                  ))}
              </div>
            </MovingScreen>
          )
        ) : burnReceipt?.kind === "waiting-stellar" ? (
          <MovingScreen
            lede={t("stellarForm.confirming")}
            steps={[
              t("moving.approve"),
              t("receipt.step.leaves", undefined, { chain: "Stellar" }),
              CHECK_STEP,
              t("moving.receive"),
            ]}
            done={1}
            nowLine={burnReceipt.statusText}
            stuck={rich("stellarForm.trackOrFinish", {
              claim: (
                <a href={`/claim?tx=${encodeURIComponent(burnReceipt.txHash)}`}>
                  {t("form.claimPage")}
                </a>
              ),
            })}
          />
        ) : reviewing ? (
          <ReviewScreen
            from="stellar"
            to={destId}
            address={target.trim()}
            rows={
              quote
                ? [
                    {
                      label: t("form.youPay"),
                      value: (
                        <>
                          <CoinLogo />{" "}
                          {t("send.usdcAmount", undefined, { amount: formatUsdc(quote.amount) })}
                        </>
                      ),
                    },
                    {
                      label: t("pass.fees"),
                      value: t("form.minusUsdc", undefined, { amount: formatUsdc(quote.fee) }),
                    },
                    ...(quote.remainder > 0n
                      ? [
                          {
                            label: t("stellarForm.staysInWallet"),
                            value: t("send.usdcAmount", undefined, {
                              amount: formatUsdc(quote.remainder),
                            }),
                          },
                        ]
                      : []),
                  ]
                : []
            }
            receive={{
              amount: quote ? formatUsdc(quote.netBurned - quote.forwardFee) : null,
            }}
            after={[
              {
                label: t("form.networkFee"),
                value: t("form.networkFeeValue", undefined, { coin: "XLM" }),
                wrap: true,
              },
              ...(dest.claimOnly
                ? [
                    {
                      label: t("form.onChain", undefined, { chain: dest.name }),
                      value: t("stellarForm.theyClaim"),
                      wrap: true,
                    },
                  ]
                : []),
            ]}
            result={
              quoteError
                ? { tone: "no", title: t("form.noPrice"), text: quoteError }
                : quote
                  ? {
                      tone: "info",
                      title: t("form.ready"),
                      text: t("form.circleMoves", undefined, { chain: dest.name }),
                    }
                  : undefined
            }
            payLabel={
              submitting
                ? (step ?? t("form.working"))
                : sendsWithVeil && ready && veilButton === "checking"
                  ? t("stellarForm.checking")
                  : sendsWithVeil && ready && veilButton === "refresh"
                    ? t("stellarForm.refresh")
                    : t("form.pay", undefined, {
                        amount: quote ? formatUsdc(quote.amount) : amountInput.trim(),
                      })
            }
            onPay={bridge}
            onBack={() => setReviewing(false)}
            busy={submitting}
            payDisabled={
              !ready || (sendsWithVeil && veilButton !== "send" && veilButton !== "refresh")
            }
          >
            {veilWatching && (
              <Notice
                tone="info"
                title={t("stellarForm.veilWatchingTitle")}
                live="polite"
                className="mt-5"
              >
                {t("stellarForm.veilWatching")}
              </Notice>
            )}

            {/* After a send the balance re-reads lower (the burn spent it) while the quote stays, so
            the shortfall must not show under the receipt. */}
            {!txHash && shortfall !== null && (
              <Notice tone="alarm" title={t("form.notEnough")} className="mt-5">
                {rich(fromSpending ? "stellarForm.shortSpending" : "stellarForm.shortWallet", {
                  balance: <span className="tabular">{formatUsdc(balance ?? 0n)}</span>,
                  needed: <span className="tabular">{formatUsdc(quote?.amount ?? 0n)}</span>,
                  short: <span className="tabular">{formatUsdc(shortfall)}</span>,
                })}
              </Notice>
            )}

            {burnReceipt?.kind === "failed" && (
              <Notice tone="alarm" title={t("stellarForm.burnFailedTitle")} className="mt-5">
                <p>{burnReceipt.message}</p>
                <p className="mt-2">
                  <a
                    href={burnReceipt.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-bone/70 underline decoration-bone/25 underline-offset-[3px] transition-colors duration-200 ease-haptic hover:text-bone hover:decoration-bone/50"
                  >
                    {t("stellarForm.viewTransaction")}
                  </a>
                </p>
              </Notice>
            )}

            {burnReceipt?.kind === "unconfirmed" && (
              <Notice tone="alarm" title={t("stellarForm.burnUnconfirmedTitle")} className="mt-5">
                <p>{burnReceipt.message}</p>
                <p className="tabular mt-2 break-all font-mono text-[0.75rem] text-bone/40">
                  {burnReceipt.txHash}
                </p>
                <p className="mt-2">
                  <a
                    href={burnReceipt.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-bone/70 underline decoration-bone/25 underline-offset-[3px] transition-colors duration-200 ease-haptic hover:text-bone hover:decoration-bone/50"
                  >
                    {t("stellarForm.checkExpert")}
                  </a>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setBurnReceipt(
                        mapStellarBurnResult(
                          "timeout",
                          burnReceipt.txHash,
                          env.stellarNetworkPassphrase,
                          burnReceipt.deadlineMs,
                        ),
                      )
                    }
                  >
                    {t("stellarForm.checkAgain")}
                  </Button>
                  {/* The way out once stellar.expert has answered: a refresh no longer clears this. */}
                  <Button size="sm" variant="quiet" onClick={startOver}>
                    {t("stellarForm.startOver")}
                  </Button>
                </div>
              </Notice>
            )}

            {burnReceipt?.kind === "not-sent" && (
              <Notice tone="alarm" title={t("stellarForm.burnNotSentTitle")} className="mt-5">
                <p>{burnReceipt.message}</p>
                <p className="tabular mt-2 break-all font-mono text-[0.75rem] text-bone/40">
                  {burnReceipt.txHash}
                </p>
                <p className="mt-2">
                  <a
                    href={burnReceipt.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-bone/70 underline decoration-bone/25 underline-offset-[3px] transition-colors duration-200 ease-haptic hover:text-bone hover:decoration-bone/50"
                  >
                    {t("stellarForm.viewTransaction")}
                  </a>
                </p>
              </Notice>
            )}

            {shownError && (
              <ErrorNotice
                error={shownError}
                className="mt-5"
                txUrl={
                  shownError.txHash
                    ? stellarExplorerTxUrl(shownError.txHash, env.stellarNetworkPassphrase)
                    : undefined
                }
              />
            )}

            {!txHash && health?.status === "down" && (
              <Notice
                tone="alarm"
                title={t("form.circleDown", undefined, { chain: dest.name })}
                className="mt-5"
              >
                <p>{health.reasons[0]}</p>
                <p className="mt-1.5 text-bone/35">{t("form.paused")}</p>
              </Notice>
            )}
            {!txHash && health?.status === "degraded" && (
              <p className="mt-5 text-[0.75rem] leading-relaxed text-bone/40">
                {t("form.degraded", undefined, { reason: health.reasons[0] ?? "" })}
              </p>
            )}
          </ReviewScreen>
        ) : (
          <>
            {sourcePicker}

            {sendsWithVeil && address && !txHash && (
              <VeilSource
                wallet={address}
                source={veilSource}
                onSourceChange={(source) => chooseVeilSpending({ source })}
                address={choice?.address ?? ""}
                onAddressChange={typeSpendingAddress}
                problem={
                  veilSecretPasted
                    ? t("stellarForm.secretKey")
                    : (spendingInput.problem ?? spendingProblem)
                }
                holds={
                  spendingAccount && spendingAccount.usdc !== null
                    ? formatUsdc(spendingAccount.usdc)
                    : null
                }
                checking={Boolean(fromSpending && spendFrom && !spendingAccount)}
                disabled={submitting}
              />
            )}

            <AmountField
              id="amount"
              value={amountInput}
              onChange={(v) => {
                setAmountInput(v);
                setSubmitError(null);
              }}
              error={amountShown.shown}
              onBlur={amountShown.onBlur}
              balance={
                maxInput !== null
                  ? { text: maxInput, onMax: () => setAmountInput(maxInput) }
                  : undefined
              }
            />

            {to === undefined && destinations.length > 1 && (
              <div className="mt-6">
                <PickerLabel>{t("route.sendTo")}</PickerLabel>
                <ChainPicker
                  legend={t("form.destinationChain")}
                  name="destination-chain"
                  options={destinations}
                  value={destId}
                  onChange={chooseDestination}
                  disabled={submitting || Boolean(txHash)}
                />
              </div>
            )}

            {domainProblem && !txHash && (
              <Notice
                tone="alarm"
                title={t("stellarForm.notSendingTitle", undefined, { chain: dest.name })}
                className="mb-5"
              >
                {domainProblem}
              </Notice>
            )}

            <AddressField
              id="destination"
              label={t("form.theirAddress", undefined, { chain: dest.name })}
              value={destination}
              onChange={(v) => {
                setDestination(v);
                setSubmitError(null);
              }}
              placeholder={destId === "sui" ? t("form.suiPlaceholder") : dest.addressPlaceholder}
              disabled={submitting || Boolean(txHash)}
              receiver={{
                to: destId,
                from: "stellar",
                options: destinations.map((d) => d.id),
                error: destinationCheck.error ?? null,
                ok: destinationCheck.ok && !recipientUnverified,
                onSwitch: onToChange,
              }}
            >
              <UseMyWallet
                family={addressFamily(destId)}
                connection={connections[addressFamily(destId)]}
                disabled={submitting || Boolean(txHash)}
                onUse={setDestination}
                onConnect={openWallets}
              />
            </AddressField>

            <SuiNameStatus sui={sui} />

            {dest.claimOnly ? (
              <SuiRecipientPanel
                address={target.trim()}
                name={sui.name}
                valid={destinationCheck.ok}
                {...(suiRelayOffered
                  ? {
                      gas: {
                        on: paySuiGas,
                        onChange: setPaySuiGas,
                        disabled: submitting || Boolean(txHash),
                      },
                    }
                  : {})}
              />
            ) : dest.needsAccountResolution ? (
              <SolanaReceiveLine
                resolving={resolving}
                recipient={recipient}
                valid={destinationCheck.ok}
              />
            ) : null}

            <TheyGet
              value={quote ? formatUsdc(quote.netBurned - quote.forwardFee) : null}
              pending={address ? (quoting ? "…" : "—") : "—"}
              htmlFor="amount"
            />

            {veilWatching && (
              <Notice
                tone="info"
                title={t("stellarForm.veilWatchingTitle")}
                live="polite"
                className="mt-5"
              >
                {t("stellarForm.veilWatching")}
              </Notice>
            )}

            {/* After a send the balance re-reads lower (the burn spent it) while the quote stays, so
            the shortfall must not show under the receipt. */}
            {!txHash && shortfall !== null && (
              <Notice tone="alarm" title={t("form.notEnough")} className="mt-5">
                {rich(fromSpending ? "stellarForm.shortSpending" : "stellarForm.shortWallet", {
                  balance: <span className="tabular">{formatUsdc(balance ?? 0n)}</span>,
                  needed: <span className="tabular">{formatUsdc(quote?.amount ?? 0n)}</span>,
                  short: <span className="tabular">{formatUsdc(shortfall)}</span>,
                })}
              </Notice>
            )}

            {burnReceipt?.kind === "failed" && (
              <Notice tone="alarm" title={t("stellarForm.burnFailedTitle")} className="mt-5">
                <p>{burnReceipt.message}</p>
                <p className="mt-2">
                  <a
                    href={burnReceipt.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-bone/70 underline decoration-bone/25 underline-offset-[3px] transition-colors duration-200 ease-haptic hover:text-bone hover:decoration-bone/50"
                  >
                    {t("stellarForm.viewTransaction")}
                  </a>
                </p>
              </Notice>
            )}

            {burnReceipt?.kind === "unconfirmed" && (
              <Notice tone="alarm" title={t("stellarForm.burnUnconfirmedTitle")} className="mt-5">
                <p>{burnReceipt.message}</p>
                <p className="tabular mt-2 break-all font-mono text-[0.75rem] text-bone/40">
                  {burnReceipt.txHash}
                </p>
                <p className="mt-2">
                  <a
                    href={burnReceipt.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-bone/70 underline decoration-bone/25 underline-offset-[3px] transition-colors duration-200 ease-haptic hover:text-bone hover:decoration-bone/50"
                  >
                    {t("stellarForm.checkExpert")}
                  </a>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setBurnReceipt(
                        mapStellarBurnResult(
                          "timeout",
                          burnReceipt.txHash,
                          env.stellarNetworkPassphrase,
                          burnReceipt.deadlineMs,
                        ),
                      )
                    }
                  >
                    {t("stellarForm.checkAgain")}
                  </Button>
                  {/* The way out once stellar.expert has answered: a refresh no longer clears this. */}
                  <Button size="sm" variant="quiet" onClick={startOver}>
                    {t("stellarForm.startOver")}
                  </Button>
                </div>
              </Notice>
            )}

            {burnReceipt?.kind === "not-sent" && (
              <Notice tone="alarm" title={t("stellarForm.burnNotSentTitle")} className="mt-5">
                <p>{burnReceipt.message}</p>
                <p className="tabular mt-2 break-all font-mono text-[0.75rem] text-bone/40">
                  {burnReceipt.txHash}
                </p>
                <p className="mt-2">
                  <a
                    href={burnReceipt.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-bone/70 underline decoration-bone/25 underline-offset-[3px] transition-colors duration-200 ease-haptic hover:text-bone hover:decoration-bone/50"
                  >
                    {t("stellarForm.viewTransaction")}
                  </a>
                </p>
              </Notice>
            )}

            {shownError && (
              <ErrorNotice
                error={shownError}
                className="mt-5"
                txUrl={
                  shownError.txHash
                    ? stellarExplorerTxUrl(shownError.txHash, env.stellarNetworkPassphrase)
                    : undefined
                }
              />
            )}

            {!txHash && health?.status === "down" && (
              <Notice
                tone="alarm"
                title={t("form.circleDown", undefined, { chain: dest.name })}
                className="mt-5"
              >
                <p>{health.reasons[0]}</p>
                <p className="mt-1.5 text-bone/35">{t("form.paused")}</p>
              </Notice>
            )}
            {!txHash && health?.status === "degraded" && (
              <p className="mt-5 text-[0.75rem] leading-relaxed text-bone/40">
                {t("form.degraded", undefined, { reason: health.reasons[0] ?? "" })}
              </p>
            )}

            <SendCta
              disabled={Boolean(address) && (!ready || !spendFrom)}
              onClick={address ? () => setReviewing(true) : connect}
            >
              {!address
                ? t("form.connectToContinue")
                : !spendFrom
                  ? t("stellarForm.enterSpending")
                  : t("form.continue")}
            </SendCta>
          </>
        )}
      </SendBody>
    </>
  );
}
