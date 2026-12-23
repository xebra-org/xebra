import type { OftErrorCode } from "@xebra/sdk/core";
import { formatError } from "./format-error";
import { t } from "./i18n";
import { type ClassifiedError, classifyWalletError } from "./wallet-error";

/**
 * What a person sees when something they started does not finish.
 *
 * Tone and wording rules (shared with UI copy and translations in `docs/i18n/glossary.md`).
 * Every failure on the site is written the same way, following NN/g's error-message guidelines and
 * the GOV.UK design system:
 *
 * 1. `title`: what happened, in a few plain words. Never "Error" or "Something went wrong" alone.
 * 2. `body`: one or two sentences on why, in the person's terms. No codes, no JSON, no stack.
 * 3. `steps`: what to do now, as direct imperative instructions ("Open Freighter and unlock it."),
 *    in order.
 * 4. `funds`: where their money is. This is the question everyone has after a failed transfer,
 *    so it is always answered, and never more confidently than we know.
 * 5. `detail`: the raw text, kept out of sight behind "Technical details" with a copy button, so
 *    support can read it without anyone opening a browser console.
 *
 * Tone rules:
 * - Use the canonical terms from `docs/i18n/glossary.md` (`USDC`, `send`, `receiver`, `wallet`,
 *   `network`, `fee`, `claim`); never drift to "digital dollar".
 * - Words we do not use: "invalid", "illegal", "oops", "sorry", "please", "console", "error code"
 *   (or their equivalents in any target language — see `docs/i18n/glossary.md`).
 * - A cancel in the wallet is the person's choice, not a failure, so it is shown calmly (`info`).
 */
export interface UserError {
  tone: "info" | "alarm";
  title: string;
  body: string;
  steps: string[];
  /**
   * - `unmoved`: certain nothing left the wallet.
   * - `uncertain`: it may have gone out; check before sending again.
   * - `unless-shown`: nothing moved unless the page shows a transaction for it.
   * - `null`: the body already says it.
   */
  funds: "unmoved" | "uncertain" | "unless-shown" | null;
  /** A transaction to check, when we have one. */
  txHash?: string | undefined;
  /** The raw failure, for "Technical details". Empty when there is nothing more to show. */
  detail: string;
}

export interface ErrorContext {
  /** The wallet's name as the person knows it ("Freighter", "MetaMask"). */
  wallet?: string | undefined;
  /** The network the transfer runs on ("Stellar", "Base"). */
  chain?: string | undefined;
  /** The token that pays the network fee ("XLM", "ETH"). */
  feeToken?: string | undefined;
}

/** Where to ask for help. Shown with the copyable details on failures we cannot explain. */
export const SUPPORT_URL = "https://x.com/xebra_exchange";
export const SUPPORT_LABEL = t("userError.supportLabel");

const ASK_FOR_HELP = t("userError.askForHelp");

/** The wallet could not be reached at all: missing, locked, or not allowed on this site. */
const NOT_CONNECTED = [
  /is not connected/i,
  /not connected/i,
  /not available/i,
  /not installed/i,
  /wallet not found/i,
  /no wallet/i,
  /is locked/i,
  /wallet locked/i,
];

/**
 * The bridge's own refusals (`describeRejectedTransaction`, `humanizeContractError` in
 * `lib/cctp-bridge.ts`). They contain "rejected", which the wallet classifier reads as a cancel, but
 * the network or contract refused these, not the person.
 */
const BRIDGE_REFUSALS = [
  /^The network rejected/i,
  /^The bridge rejected/i,
  /^The transfer was rejected by/i,
  /^Stellar rejected/i,
  /^Solana rejected/i,
];

/**
 * Text we can show as it is: one short sentence a person wrote, with no log, JSON, stack trace or
 * long hex in it. The app's own messages ("We could not get Circle's delivery fee just now…") pass;
 * a Soroban diagnostic log or a library's `TypeError` does not.
 */
export function isReadable(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > 220) return false;
  if (trimmed.includes("\n")) return false;
  if (/[{}[\]]/.test(trimmed)) return false;
  if (/\b(TypeError|ReferenceError|SyntaxError|undefined|null|NaN)\b/.test(trimmed)) return false;
  if (/\bError\(|HostError|at \S+ \(|0x[0-9a-f]{24,}/i.test(trimmed)) return false;
  return true;
}

function walletName(ctx: ErrorContext): string {
  return ctx.wallet?.trim() || t("userError.yourWallet");
}

/** Capitalises the first letter, for a wallet name that starts a title ("your wallet" → "Your wallet"). */
function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A transaction hash buried in a message, so the person can be pointed at it. */
function hashIn(err: unknown, raw: string): string | undefined {
  if (typeof err === "object" && err !== null && "txHash" in err) {
    const h = (err as { txHash: unknown }).txHash;
    if (typeof h === "string" && h.length > 0) return h;
  }
  return raw.match(/\b(0x[0-9a-fA-F]{64}|[0-9a-f]{64})\b/)?.[1];
}

/** The sentences `classifyWalletError` writes itself; anything else in `message` came from a form. */
const CLASSIFIER_WORDING = [
  /^You cancelled in your wallet/,
  /^Your wallet already has a request open/,
  /^Your wallet is on the wrong network/,
  /^Your wallet disconnected/,
  /^Your wallet has not authorized/,
  /^The request timed out/,
  /^A network error occurred/,
  /^Your wallet does not have enough/,
  /^The transaction failed on-chain/,
  /^An unexpected wallet error/,
];

/** A form's own explanation carried in a `ClassifiedError`, when it wrote one. */
function ownMessage(c: ClassifiedError): string | null {
  if (c.message === c.raw || !isReadable(c.message)) return null;
  return CLASSIFIER_WORDING.some((p) => p.test(c.message)) ? null : c.message;
}

/** Turns a classified wallet failure into the message a person sees. */
export function fromClassified(
  c: ClassifiedError,
  ctx: ErrorContext = {},
  txHash?: string,
): UserError {
  const wallet = walletName(ctx);
  const Wallet = sentence(wallet);
  const names = { wallet, Wallet };
  const own = ownMessage(c);
  const detail = c.raw === own ? "" : c.raw;

  switch (c.kind) {
    case "declined":
    case "popup":
      return {
        tone: "info",
        title: t("userError.cancelled.title", undefined, names),
        body: t("userError.cancelled.body"),
        steps: [t("userError.cancelled.step")],
        funds: "unmoved",
        detail: "",
      };
    case "pending":
      return {
        tone: "alarm",
        title: t("userError.pending.title", undefined, names),
        body: t("userError.pending.body", undefined, names),
        steps: [t("userError.pending.step", undefined, names), t("userError.sendAgain")],
        funds: "unmoved",
        detail,
      };
    case "wrong_network":
      return {
        tone: "alarm",
        title: t("userError.wrongNetwork.title", undefined, names),
        body: ctx.chain
          ? t("userError.wrongNetwork.body", undefined, { ...names, chain: ctx.chain })
          : t("userError.wrongNetwork.bodyNoChain", undefined, names),
        steps: [
          ctx.chain
            ? t("userError.wrongNetwork.step", undefined, { ...names, chain: ctx.chain })
            : t("userError.wrongNetwork.stepNoChain", undefined, names),
          t("userError.sendAgain"),
        ],
        funds: "unmoved",
        detail,
      };
    case "funds":
      return {
        tone: "alarm",
        title: t("userError.funds.title"),
        body: ctx.feeToken !== undefined
          ? t("userError.funds.body", undefined, { token: ctx.feeToken })
          : t("userError.funds.bodyNoToken"),
        steps: [t("userError.funds.step"), t("userError.sendAgain")],
        funds: "unmoved",
        detail,
      };
    case "onchain":
      return {
        tone: "alarm",
        title: t("userError.onchain.title"),
        body: own ?? (isReadable(c.raw) ? c.raw : t("userError.onchain.body")),
        steps: [t("userError.onchain.step"), ASK_FOR_HELP],
        funds: "unmoved",
        detail,
      };
    case "network":
      return {
        tone: "alarm",
        title: t("userError.network.title"),
        body: own ?? t("userError.network.body"),
        steps: [t("userError.checkActivity", undefined, names), t("userError.sendAgainIfMissing")],
        funds: "uncertain",
        txHash,
        detail,
      };
    case "timeout":
      return {
        tone: "alarm",
        title: t("userError.timeout.title"),
        body: own ?? t("userError.timeout.body"),
        steps: [t("userError.checkActivity", undefined, names), t("userError.sendAgainIfMissing")],
        funds: "uncertain",
        txHash,
        detail,
      };
    default:
      return {
        tone: "alarm",
        title: t("userError.default.title"),
        body: own ?? (isReadable(c.raw) ? c.raw : t("userError.default.body")),
        steps: [t("userError.sendAgain"), ASK_FOR_HELP],
        funds: "unless-shown",
        txHash,
        detail: own || !isReadable(c.raw) ? detail : "",
      };
  }
}

/**
 * The message for anything thrown while connecting, signing or sending. Reads the failure in this
 * order: the wallet could not be reached, a transaction that may have gone out, then whatever
 * `classifyWalletError` recognises.
 */
export function describeError(err: unknown, ctx: ErrorContext = {}): UserError {
  const raw = formatError(err);
  const wallet = walletName(ctx);
  const Wallet = sentence(wallet);
  const names = { wallet, Wallet };
  const txHash = hashIn(err, raw);

  // Signed and handed over, but no answer came back: the one case where sending again could pay
  // twice. `UncertainSubmitError` (Stellar) and `EvmBurnUncertainError` (EVM) both mean this.
  if (
    err instanceof Error &&
    (err.name === "UncertainSubmitError" || (err as { mayHaveSent?: unknown }).mayHaveSent === true)
  ) {
    return {
      tone: "alarm",
      title: t("userError.unsure.title"),
      body: t("userError.unsure.body"),
      steps: [
        txHash
          ? t("userError.unsure.stepWithTx")
          : t("userError.checkActivity", undefined, names),
        t("userError.unsure.stepNever"),
      ],
      funds: "uncertain",
      txHash,
      detail: formatError((err as { cause?: unknown }).cause ?? err),
    };
  }

  if (NOT_CONNECTED.some((p) => p.test(raw))) {
    return {
      tone: "alarm",
      title: t("userError.notConnected.title", undefined, names),
      body: t("userError.notConnected.body", undefined, names),
      steps: [
        t("userError.notConnected.step1", undefined, names),
        t("userError.notConnected.step2", undefined, names),
        t("userError.sendAgain"),
      ],
      funds: "unmoved",
      detail: raw,
    };
  }

  if (BRIDGE_REFUSALS.some((p) => p.test(raw))) {
    return fromClassified({ kind: "onchain", message: raw, maybeSent: false, raw }, ctx, txHash);
  }

  return fromClassified(classifyWalletError(err), ctx, txHash);
}

/**
 * One of the app's own sentences ("We could not get Circle's delivery fee just now, so nothing was
 * sent."), shown under a plain title. These are written for people already, and say themselves
 * whether anything moved.
 */
export function messageError(
  text: string,
  opts: { title?: string; steps?: string[] } = {},
): UserError {
  return {
    tone: "alarm",
    title: opts.title ?? t("userError.notSent.title"),
    body: text,
    steps: opts.steps ?? [],
    funds: /nothing was sent|nothing has moved|no usdc has moved|nothing moved/i.test(text)
      ? null
      : "unmoved",
    detail: "",
  };
}

/**
 * A LayerZero send that stops before it leaves the wallet, from the SDK's `OftError` codes. Every
 * one is raised before anything is signed, so each says nothing left the wallet.
 */
export function oftUserError(
  code: OftErrorCode,
  ctx: { coin?: string; from?: string; to?: string; feeToken?: string } = {},
): UserError {
  const coin = ctx.coin ?? t("userError.oft.thisCoin");
  const to = ctx.to ?? t("userError.oft.thatNetwork");
  const feeToken = ctx.feeToken ?? t("userError.oft.theNetworkCoin");
  const vars = { coin, to, feeToken };
  const stopped = (title: string, body: string, steps: string[], detail = ""): UserError => ({
    tone: "alarm",
    title,
    body,
    steps,
    funds: "unmoved",
    detail,
  });

  switch (code) {
    case "paused":
      return stopped(
        t("userError.oft.paused.title", undefined, vars),
        t("userError.oft.paused.body", undefined, vars),
        [t("userError.oft.paused.step")],
      );
    case "send_limit":
      return stopped(
        t("userError.oft.sendLimit.title"),
        t("userError.oft.sendLimit.body", undefined, vars),
        [t("userError.oft.sendLimit.step")],
      );
    case "insufficient_fee":
      return stopped(
        t("userError.oft.insufficientFee.title", undefined, vars),
        t("userError.oft.insufficientFee.body", undefined, vars),
        [t("userError.oft.insufficientFee.step", undefined, vars), t("userError.sendAgain")],
      );
    case "recipient_cannot_receive":
      return stopped(
        t("userError.oft.cannotReceive.title", undefined, vars),
        t("userError.oft.cannotReceive.body", undefined, vars),
        [t("userError.oft.cannotReceive.step", undefined, vars), t("userError.sendAgain")],
      );
    case "bad_recipient":
      return stopped(
        t("userError.oft.badRecipient.title"),
        t("userError.oft.badRecipient.body", undefined, vars),
        [t("userError.oft.badRecipient.step")],
      );
    case "no_route":
      return stopped(
        t("userError.oft.noRoute.title", undefined, vars),
        t("userError.oft.noRoute.body", undefined, vars),
        [t("userError.oft.noRoute.step")],
      );
    case "insufficient_balance":
      return stopped(
        t("userError.oft.insufficientBalance.title", undefined, vars),
        t("userError.oft.insufficientBalance.body", undefined, vars),
        [t("userError.oft.insufficientBalance.step")],
      );
    case "bad_amount":
      return stopped(
        t("userError.oft.badAmount.title"),
        t("userError.oft.badAmount.body"),
        [t("userError.oft.badAmount.step")],
      );
    case "quote_failed":
      return stopped(
        t("userError.oft.quoteFailed.title", undefined, vars),
        t("userError.oft.quoteFailed.body", undefined, vars),
        [t("userError.oft.quoteFailed.step")],
      );
  }
}
