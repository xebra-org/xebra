"use client";

import { type TransferStep, hyperliquidExchangeBody } from "@xebra/sdk/build";
import {
  EVM_CHAINS,
  type HyperliquidDestination,
  checkAddressOn,
  checkSolanaAddress,
  formatUsdc6,
  parseUsdcAmount,
} from "@xebra/sdk/core";
import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { SentFigures } from "../../app/sui/sui-evm";
import { takeCarriedAddress } from "../../lib/address-family";
import { reportError } from "../../lib/format-error";
import {
  type RememberedWithdrawal,
  type WithdrawalStatus,
  readHyperliquidBalances,
  recallHyperliquidTransfer,
  rememberHyperliquidTransfer,
  statusView,
  submitSigned,
} from "../../lib/hyperliquid/client";
import { t } from "../../lib/i18n";
import { rich } from "../../lib/i18n/rich";
import { noteArrived, noteSent } from "../../lib/my-transfers";
import { nextPollDelay, shouldShowPollNotice } from "../../lib/poll-backoff";
import { routeDestination } from "../../lib/route-destination";
import { firstTo, useRouteSync } from "../../lib/use-route-sync";
import { type UserError, fromClassified, messageError } from "../../lib/user-error";
import { classifyWalletError } from "../../lib/wallet-error";
import { parseChainId } from "../../lib/wallets/evm";
import { Button } from "../ui/button";
import { ErrorNotice } from "../ui/error-notice";
import { Notice } from "../ui/notice";
import { useWallets } from "../wallet/wallet-provider";
import { CHAIN_NAMES } from "./chain-glyph";
import { ChainPicker, PickerLabel } from "./chain-picker";
import { CHECK_PENDING, CHECK_STEP } from "./progress-words";
import { CopyButton } from "./receipt";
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

/**
 * A withdrawal from Hyperliquid (HyperCore), straight to another chain through Circle.
 *
 * The person signs two gas-free Hyperliquid messages in the wallet they trade with: the withdrawal
 * (`sendToEvmWithData`, which Circle burns on HyperEVM and delivers) and Xebra's fee (a USDC send on
 * Hyperliquid). Both are signed before either is sent, so declining either sends nothing. The page
 * then posts them to Hyperliquid, withdrawal first, and follows the withdrawal through Xebra's
 * `/v1` status until it lands. Prices, both messages and the status all come from `/v1`; the
 * browser only reads the balance and posts what was signed.
 *
 * Hyperliquid's own Withdraw button sends USDC to Arbitrum, Base, Ethereum and Polygon
 * (docs/hyperliquid-withdraw.md), so the copy leads with the chains it cannot reach.
 */

export interface HyperliquidSourceConfig {
  available: boolean;
  /** Why it is unavailable, in a sentence. */
  reason: string | null;
  destinations: HyperliquidDestination[];
  maxUsdc: string | null;
}

/** `/v1/quote`'s answer, as far as this form reads it. */
interface WireQuote {
  amount: string;
  recipientGets: string;
  fees: { xebra: string; delivery: string; activation?: string; total: string };
  minimum: string;
}

const POLL_MS = 4_000;
const BALANCE_MS = 30_000;
const QUOTE_DEBOUNCE_MS = 350;
/** Arbitrum: what Circle's and Hyperliquid's own examples sign with when a wallet will not say. */
const DEFAULT_SIGNATURE_CHAIN = 42161;

const nameOf = (d: HyperliquidDestination) => CHAIN_NAMES[d];
const short = (s: string) => `${s.slice(0, 6)}…${s.slice(-4)}`;
const units = (s: string) => (/^0+(\.0+)?$/.test(s) ? 0n : parseUsdcAmount(s));

async function problemDetail(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { detail?: unknown } | null;
  return typeof body?.detail === "string" ? body.detail : t("hlForm.unreachable");
}

/** Asks the wallet to sign one Hyperliquid message. */
async function signTyped(
  provider: { request(a: { method: string; params?: unknown[] }): Promise<unknown> },
  address: string,
  step: TransferStep,
): Promise<string> {
  if (step.tx.kind !== "hyperliquid") throw new Error("not a Hyperliquid step");
  const sig = await provider.request({
    method: "eth_signTypedData_v4",
    params: [address, JSON.stringify(step.tx.typedData)],
  });
  if (typeof sig !== "string") throw new Error(t("hlForm.noSignature"));
  return sig;
}

export function HyperliquidBridgeForm({
  config,
  sourcePicker,
  onBusyChange,
  to: routeTo,
  onToChange,
  onOptions,
}: {
  /** The To tile's pick on the send screen; the form's own picker is hidden while it is given. */
  to?: string;
  onToChange?: (id: string) => void;
  onOptions?: (ids: readonly string[]) => void;
  config: HyperliquidSourceConfig;
  sourcePicker?: React.ReactNode;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { connections, open: openWallets } = useWallets();
  const wallet = connections.evm ?? null;
  const address = wallet?.address ?? null;
  const provider = wallet?.provider ?? null;

  const [to, setTo] = useState<HyperliquidDestination>(() =>
    firstTo(
      routeTo,
      config.destinations,
      // Solana first: the chain Hyperliquid's own button cannot send USDC to that people ask for most.
      config.destinations.includes("solana") ? "solana" : (config.destinations[0] ?? "arc"),
    ),
  );
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [step, setStep] = useState<
    "idle" | "preparing" | "sign-withdrawal" | "sign-fee" | "sending"
  >("idle");
  const [error, setError] = useState<UserError | null>(null);
  const [sent, setSent] = useState<RememberedWithdrawal | null>(null);
  const [saved, setSaved] = useState(true);
  const [unheard, setUnheard] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    const r = recallHyperliquidTransfer();
    if (r) setSent(r);
  }, []);

  // The Hyperliquid balance of the connected wallet, read straight from Hyperliquid.
  const [balances, setBalances] = useState<{ perps: bigint; spot: bigint } | null | undefined>();
  useEffect(() => {
    if (!address) {
      setBalances(undefined);
      return;
    }
    let live = true;
    const load = async () => {
      const b = await readHyperliquidBalances(address);
      if (live) setBalances(b);
    };
    void load();
    const every = setInterval(load, BALANCE_MS);
    return () => {
      live = false;
      clearInterval(every);
    };
  }, [address]);

  const evm = to !== "solana" ? EVM_CHAINS[to] : null;
  const amountUnits = parseUsdcAmount(amount.trim());
  const recipientCheck = useMemo(() => {
    const r = recipient.trim();
    if (r === "") return { ok: false as const, error: null };
    const c = evm ? checkAddressOn(evm, r) : checkSolanaAddress(r);
    return c.ok
      ? { ok: true as const, error: null }
      : { ok: false as const, error: c.error ?? t("hlForm.badAddress") };
  }, [recipient, evm]);

  // Xebra's price for this amount and account, asked again as the inputs settle.
  const [quote, setQuote] = useState<{
    key: string;
    value: WireQuote | null;
    error: string | null;
  }>();
  const quoteKey = `${to}:${amountUnits ?? ""}:${address ?? ""}`;
  useEffect(() => {
    if (sent || amountUnits === null || !config.available) return;
    let live = true;
    const every = setTimeout(async () => {
      const q = new URLSearchParams({ from: "hyperliquid", to, amount: amount.trim() });
      if (address) q.set("sender", address);
      try {
        const res = await fetch(`/v1/quote?${q}`, { cache: "no-store" });
        const value = res.ok ? ((await res.json()) as WireQuote) : null;
        const err = res.ok ? null : await problemDetail(res);
        if (live) setQuote({ key: quoteKey, value, error: err });
      } catch {
        if (live) {
          setQuote({
            key: quoteKey,
            value: null,
            error: t("hlForm.noPrice"),
          });
        }
      }
    }, QUOTE_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(every);
    };
  }, [quoteKey, sent, amountUnits, to, amount, address, config.available]);
  const current = quote?.key === quoteKey ? quote : null;

  const total = balances ? balances.perps + balances.spot : null;
  const overBalance = amountUnits !== null && total !== null && amountUnits > total;
  const capUnits = config.maxUsdc !== null ? parseUsdcAmount(config.maxUsdc) : null;
  const overCap = amountUnits !== null && capUnits !== null && amountUnits > capUnits;
  const amountError = overCap
    ? t("hlForm.limit", undefined, { max: config.maxUsdc ?? "" })
    : overBalance && total !== null
      ? t("hlForm.canWithdraw", undefined, { amount: formatUsdc6(total) })
      : null;

  const canSend =
    config.available &&
    Boolean(provider && address) &&
    amountUnits !== null &&
    !overCap &&
    !overBalance &&
    recipientCheck.ok &&
    current?.value != null &&
    step === "idle";

  const send = useCallback(async () => {
    if (!provider || !address || amountUnits === null || !current?.value) return;
    setError(null);
    setUnheard(false);
    setStep("preparing");
    // Set once a signed withdrawal may have reached Hyperliquid: only then can money have moved.
    let posted = false;
    try {
      const chainId =
        wallet?.chainId ??
        parseChainId(await provider.request({ method: "eth_chainId" }).catch(() => undefined)) ??
        DEFAULT_SIGNATURE_CHAIN;
      const res = await fetch("/v1/transfers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          from: "hyperliquid",
          to,
          amount: amount.trim(),
          sender: address,
          recipient: recipient.trim(),
          maxTotalFee: current.value.fees.total,
          signatureChainId: chainId,
        }),
      });
      if (!res.ok) {
        const detail = await problemDetail(res);
        setError(messageError(detail, { title: t("hlForm.notStarted") }));
        return;
      }
      const built = (await res.json()) as { steps?: TransferStep[] };
      const [withdrawal, fee] = built.steps ?? [];
      if (
        withdrawal?.id !== "burn" ||
        withdrawal.tx.kind !== "hyperliquid" ||
        fee?.id !== "fee" ||
        fee.tx.kind !== "hyperliquid" ||
        withdrawal.tx.typedData.domain.chainId !== chainId
      ) {
        setError(
          messageError(t("hlForm.unrecognised"), {
            title: t("hlForm.notStarted"),
          }),
        );
        return;
      }

      // Both signatures first: declining either one sends nothing at all.
      let sigWithdrawal: string;
      let sigFee: string;
      try {
        setStep("sign-withdrawal");
        sigWithdrawal = await signTyped(provider, address, withdrawal);
        setStep("sign-fee");
        sigFee = await signTyped(provider, address, fee);
      } catch (err) {
        const c = classifyWalletError(err);
        reportError("hyperliquid signature failed", c.raw);
        setError(
          fromClassified(
            { ...c, maybeSent: false },
            { wallet: wallet?.walletName, chain: "Hyperliquid" },
          ),
        );
        return;
      }

      setStep("sending");
      posted = true;
      const outcome = await submitSigned(
        withdrawal.tx.exchangeUrl,
        hyperliquidExchangeBody(withdrawal.tx, sigWithdrawal),
      );
      if (!outcome.ok && outcome.refused) {
        posted = false;
        setError(messageError(outcome.message, { title: t("hlForm.refused") }));
        return;
      }
      // The withdrawal is out (or may be). Xebra's fee follows; if it fails, the withdrawal stands.
      if (outcome.ok) {
        const paid = await submitSigned(
          fee.tx.exchangeUrl,
          hyperliquidExchangeBody(fee.tx, sigFee),
        );
        if (!paid.ok) reportError("xebra hyperliquid fee not sent", paid.message);
      } else {
        setUnheard(true);
      }
      const id = `${address.toLowerCase()}:${withdrawal.tx.nonce}`;
      const r: RememberedWithdrawal = { id, to, at: Date.now() };
      setSaved(rememberHyperliquidTransfer(r));
      // A withdrawal has no hash of its own until Hyperliquid sends it on; the form follows it by id.
      noteSent({
        tx: id,
        from: "hyperliquid",
        to,
        sender: address,
        receiver: recipient.trim(),
        amount: current?.value?.recipientGets ?? null,
        at: r.at,
        href: "/?from=hyperliquid",
      });
      setSent(r);
    } catch (err) {
      reportError("hyperliquid withdrawal failed", err);
      setError(
        posted
          ? {
              tone: "alarm",
              title: t("hlForm.lost"),
              body: t("hlForm.lostBody"),
              steps: [t("hlForm.lostStep1"), t("hlForm.lostStep2")],
              funds: "uncertain",
              detail: "",
            }
          : messageError(t("hlForm.prepareFailed"), {
              title: t("hlForm.notStarted"),
            }),
      );
    } finally {
      setStep("idle");
    }
  }, [provider, address, amountUnits, current, wallet, to, amount, recipient]);

  const busy = step !== "idle" || sent !== null;
  const pickTo = (id: HyperliquidDestination) => {
    setError(null);
    // An address for one kind of chain is never right for another, unless the address itself
    // asked for this chain ("Switch to …").
    const carried = takeCarriedAddress(id);
    if (carried) setRecipient(carried);
    else if ((id === "solana") !== (to === "solana")) setRecipient("");
    setTo(id);
  };
  useRouteSync<HyperliquidDestination>({
    to: routeTo,
    current: to,
    options: config.destinations,
    locked: busy,
    apply: pickTo,
    onToChange,
    onOptions,
  });

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  function startOver() {
    rememberHyperliquidTransfer(null);
    setReviewing(false);
    setSent(null);
    setSaved(true);
    setUnheard(false);
    setError(null);
    setAmount("");
  }

  const q = current?.value ?? null;
  const figures: SentFigures = {
    got: q?.recipientGets ?? null,
    paid: q?.amount ?? null,
    fees: q?.fees.total ?? null,
  };

  let body: React.ReactNode;
  if (!config.available) {
    body = (
      <>
        {sourcePicker}
        <Notice tone="info" title={t("hlForm.closedTitle")}>
          {t("hlForm.closedBody", undefined, {
            reason: config.reason ?? t("hlForm.closedReason"),
          })}
        </Notice>
      </>
    );
  } else if (sent) {
    body = (
      <Tracking
        sent={sent}
        saved={saved}
        unheard={unheard}
        address={recipient.trim()}
        figures={figures}
        onReset={startOver}
      />
    );
  } else {
    const label =
      step === "preparing"
        ? t("form.preparing")
        : step === "sign-withdrawal"
          ? t("hlForm.sign1")
          : step === "sign-fee"
            ? t("hlForm.sign2")
            : step === "sending"
              ? t("hlForm.sending")
              : t("form.pay", undefined, { amount: q?.amount ?? amount.trim() });
    const errorNotice = error && <ErrorNotice error={error} className="mt-5" />;
    const activation = q?.fees.activation ? units(q.fees.activation) : 0n;
    body = reviewing ? (
      <ReviewScreen
        from="hyperliquid"
        to={to}
        address={recipient.trim()}
        rows={
          q
            ? [
                {
                  label: t("form.youPay"),
                  value: (
                    <>
                      <CoinLogo /> {q.amount} USDC
                    </>
                  ),
                },
                {
                  label: t("form.deliveryFee"),
                  value: t("form.minusUsdc", undefined, { amount: q.fees.delivery }),
                },
                ...(activation !== null && activation > 0n
                  ? [
                      {
                        label: t("hlForm.activation"),
                        value: t("form.minusUsdc", undefined, { amount: q.fees.activation ?? "" }),
                      },
                    ]
                  : []),
                {
                  label: t("form.xebraFee"),
                  value: t("form.minusUsdc", undefined, { amount: q.fees.xebra }),
                },
              ]
            : []
        }
        receive={{ amount: q?.recipientGets ?? null }}
        after={[
          { label: t("form.networkFee"), value: t("hlForm.noNetworkFee"), wrap: true },
          ...(activation !== null && activation > 0n
            ? [
                {
                  label: t("hlForm.activation"),
                  value: t("hlForm.activationNote"),
                  wrap: true,
                },
              ]
            : []),
          {
            label: t("form.onChain", undefined, { chain: nameOf(to) }),
            value: t("form.circleDelivers", undefined, {
              coin: evm?.nativeCurrency.symbol ?? "SOL",
            }),
            wrap: true,
          },
        ]}
        result={
          current?.error
            ? { tone: "no", title: t("hlForm.cannotPrice"), text: current.error }
            : q
              ? {
                  tone: "info",
                  title: t("form.ready"),
                  text: t("form.circleMoves", undefined, { chain: nameOf(to) }),
                }
              : undefined
        }
        payLabel={label}
        onPay={send}
        onBack={() => setReviewing(false)}
        busy={step !== "idle"}
        payDisabled={!canSend}
      >
        {errorNotice}
      </ReviewScreen>
    ) : (
      <>
        {sourcePicker}

        {routeTo === undefined && (
          <div className="field">
            <PickerLabel>{t("form.sendTo")}</PickerLabel>
            <ChainPicker<HyperliquidDestination>
              legend={t("form.destinationChain")}
              name="hyperliquid-destination"
              options={config.destinations.map((id) => ({ id, name: nameOf(id) }))}
              value={to}
              onChange={pickTo}
              disabled={step !== "idle"}
            />
          </div>
        )}

        <AmountField
          id="hyperliquid-amount"
          value={amount}
          onChange={(v) => {
            setAmount(v);
            setError(null);
          }}
          error={
            amount.trim() === ""
              ? undefined
              : amountUnits === null
                ? t("form.amountFormat")
                : (amountError ?? undefined)
          }
          balance={total !== null ? { text: formatUsdc6(total) } : undefined}
        />

        <AddressField
          id="hyperliquid-recipient"
          label={t("form.theirAddress", undefined, { chain: nameOf(to) })}
          value={recipient}
          onChange={(v) => {
            setRecipient(v);
            setError(null);
          }}
          placeholder={to === "solana" ? t("form.theirSolanaWallet") : "0x…"}
          disabled={step !== "idle"}
          receiver={{
            to,
            from: "hyperliquid",
            options: config.destinations,
            error: recipientCheck.error,
            ok: recipientCheck.ok,
            onSwitch: onToChange,
          }}
        >
          {address && to !== "solana" && recipient.trim() === "" && (
            <button type="button" className="memo-link" onClick={() => setRecipient(address)}>
              {t("form.useMyAddress", undefined, { chain: nameOf(to), address: short(address) })}
            </button>
          )}
        </AddressField>

        <TheyGet
          value={q?.recipientGets ?? null}
          pending={amountUnits === null || current?.error || amountError ? "—" : "…"}
          htmlFor="hyperliquid-amount"
        />

        {current?.error && (
          <Notice tone="alarm" title={t("hlForm.cannotPrice")} className="mb-5">
            {current.error}
          </Notice>
        )}
        {errorNotice}

        <SendCta
          disabled={Boolean(address) && !canSend}
          onClick={address ? () => setReviewing(true) : () => openWallets(["evm"])}
          {...(address
            ? {}
            : {
                foot: t("hlForm.connectFoot"),
              })}
        >
          {address ? t("form.continue") : t("form.connectToContinue")}
        </SendCta>
      </>
    );
  }

  return (
    <>
      <h2 id="bridge-heading" className="sr-only">
        {t("hlForm.heading", undefined, { to: nameOf(to) })}
      </h2>
      <SendBody>{body}</SendBody>
    </>
  );
}

/** A withdrawal on its way, followed through `/v1` until it lands, then the boarding pass. */
function Tracking({
  sent,
  saved,
  unheard,
  address,
  figures,
  onReset,
}: {
  sent: RememberedWithdrawal;
  saved: boolean;
  unheard: boolean;
  /** The address typed for it, when this tab still knows it. */
  address: string;
  figures: SentFigures;
  onReset: () => void;
}) {
  const [status, setStatus] = useState<WithdrawalStatus | null>(null);
  const [pollError, setPollError] = useState(false);
  const view = status ? statusView(status) : null;
  const dest = routeDestination(sent.to);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const tick = async () => {
      try {
        const res = await fetch(`/v1/transfers/hyperliquid/${encodeURIComponent(sent.id)}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const s = (await res.json()) as WithdrawalStatus;
        if (cancelled) return;
        failures = 0;
        setPollError(false);
        setStatus(s);
        if (s.state === "delivered") {
          rememberHyperliquidTransfer(null);
          noteArrived(sent.id);
          return;
        }
      } catch {
        if (cancelled) return;
        failures += 1;
        if (shouldShowPollNotice(failures)) setPollError(true);
      }
      if (!cancelled) timer = setTimeout(tick, nextPollDelay(failures, POLL_MS));
    };
    void tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sent.id]);

  if (view?.done) {
    return (
      <DonePass
        from="hyperliquid"
        to={sent.to}
        address={address}
        got={{ label: t("form.theyGotAbout"), amount: figures.got ?? "—" }}
        paid={figures.paid ? t("send.usdcAmount", undefined, { amount: figures.paid }) : "—"}
        fees={figures.fees ? t("send.usdcAmount", undefined, { amount: figures.fees }) : "—"}
        date={today()}
        onAgain={onReset}
        share={{
          text: t("form.shareText", undefined, { from: "Hyperliquid", to: dest.name }),
          ...(status?.deliveryTx ? { url: dest.explorerTxUrl(status.deliveryTx) } : {}),
        }}
        details={
          status?.deliveryTx
            ? [
                <a
                  key="dlv"
                  href={dest.explorerTxUrl(status.deliveryTx)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("form.chainTransaction", undefined, {
                    chain: dest.name,
                    hash: short(status.deliveryTx),
                  })}
                </a>,
              ]
            : undefined
        }
      />
    );
  }

  return (
    <MovingScreen
      lede={t("form.circleMovesRest", undefined, { chain: dest.name })}
      steps={[
        t("hlForm.youSign"),
        t("receipt.step.leaves", undefined, { chain: "Hyperliquid" }),
        CHECK_STEP,
        t("receipt.step.receive"),
      ]}
      done={
        status && (status.state === "delivering" || view?.problem)
          ? 3
          : view && view.step > 1
            ? 2
            : 1
      }
      nowLine={
        view?.problem
          ? t("form.couldNotDeliverIt", undefined, { chain: dest.name })
          : status?.state === "delivering"
            ? t("form.delivering", undefined, { chain: dest.name })
            : view && view.step > 1
              ? CHECK_PENDING
              : t("hlForm.handing")
      }
      stuck={t("hlForm.stuck")}
    >
      {unheard && (
        <Notice tone="info" title={t("hlForm.unheardTitle")} className="mt-3">
          {t("hlForm.unheardBody")}
        </Notice>
      )}
      {pollError && (
        <Notice tone="info" title={t("form.statusDown")} className="mt-3">
          {t("hlForm.safe")}
        </Notice>
      )}
      {view?.problem && (
        <Notice tone="alarm" title={t("form.couldntDeliverTitle")} className="mt-3">
          <p className="max-w-[60ch] text-pretty">{view.problem}</p>
          {view.claimUrl && (
            <a
              href={view.claimUrl}
              className="mt-3 inline-flex items-center gap-1 underline underline-offset-[3px]"
            >
              {t("form.openClaim")}
            </a>
          )}
        </Notice>
      )}
      {view?.note && <p className="hint">{view.note}</p>}
      {saved ? (
        <p className="hint">{t("stellarForm.safeToClose")}</p>
      ) : (
        <p className="hint">
          {rich("hlForm.notSaved", {
            id: <span className="tabular font-mono">{short(sent.id)}</span>,
            copy: <CopyButton value={sent.id} label={t("hlForm.idLabel")} />,
          })}
        </p>
      )}
      <div className="mt-3">
        <Button variant="quiet" size="sm" onClick={onReset}>
          {t("stellarForm.startOver")}
        </Button>
      </div>
    </MovingScreen>
  );
}
