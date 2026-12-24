"use client";

import { t } from "../../lib/i18n";
import { Connection } from "@solana/web3.js";
import type { CircleHealth } from "@xebra/cctp-client";
import {
  type DeepLink,
  EVM_CHAINS,
  type EvmChainId,
  type FeePlan,
  STELLAR_CCTP_DOMAIN,
  amountForBurn,
  checkAddressOn,
  explorerTxUrl,
  flatFeeFor,
  formatUsdc6,
  isEvmChainId,
  planEvmFee,
} from "@xebra/sdk/core";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { type Attest, type Delivery, Progress } from "../../app/sui/sui-client";
import { ForwardedProgress, feeRows } from "../../app/sui/sui-evm";
import { takeCarriedAddress } from "../../lib/address-family";
import { type DeliveryView, getDelivery, getRouteHealth } from "../../lib/circle-status";
import { reportError } from "../../lib/format-error";
import { linkFields } from "../../lib/link-prefill";
import { unitsToInput } from "../../lib/max-amount";
import { noteArrived, noteSent } from "../../lib/my-transfers";
import {
  BUILD_TIMED_OUT,
  fetchBeforeSigning,
  nextPollDelay,
  shouldShowPollNotice,
} from "../../lib/poll-backoff";
import { waitForSignature } from "../../lib/solana-confirm";
import {
  STELLAR_RECIPIENT_INVALID,
  STELLAR_RECIPIENT_PLACEHOLDER,
  readStellarRecipient,
  stellarRecipientHint,
} from "../../lib/stellar-recipient";
import { claimOnStellar } from "../../lib/sui-stellar/claim-client";
import { firstTo, useRouteSync } from "../../lib/use-route-sync";
import { useUsdcBalance } from "../../lib/use-usdc-balance";
import { fromClassified } from "../../lib/user-error";
import { type ClassifiedError, classifyWalletError } from "../../lib/wallet-error";
import { ErrorNotice } from "../ui/error-notice";
import { Notice } from "../ui/notice";
import { useWallets } from "../wallet/wallet-provider";
import type { Chain } from "./chain-glyph";
import { ChainPicker, PickerLabel } from "./chain-picker";
import {
  AddressField,
  AmountField,
  CoinLogo,
  ReviewScreen,
  SendBody,
  SendCta,
  TheyGet,
} from "./send-ui";
import { StellarReceiveLine, useStellarReceiveCheck } from "./stellar-receive-check";

/**
 * A transfer that starts on Solana: burn native USDC there with the connected Solana wallet, and
 * it is minted on an EVM chain (delivered by Circle's Forwarding Service) or on Stellar (completed
 * by our relayer, or by the owner from their own Stellar wallet).
 *
 * The server builds the burn (`/api/solana-source/build`), simulated and co-signed by a one-time
 * event-account key; the wallet adds the only signature it is missing. Xebra's flat fee (0.10
 * USDC) rides in the same transaction, out of the amount entered: the burn is the rest. The person
 * also pays Circle's delivery fee (none into Stellar) and Solana's own network costs.
 *
 * Which destinations exist is the server's `SOLANA_SENDS_TO`, read through `/api/solana-source/config`.
 */

const SOLANA_DOMAIN = 5;
const STORAGE_KEY = "xebra.solana-source.transfer";
const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
const POLL_MS = 5000;
const HEALTH_MS = 30_000;
/** As in `sui-evm.tsx`: Iris can show the attestation a moment before the delivery under way. */
const CLAIM_GRACE_MS = 10 * 60_000;
/** Measured on mainnet: the burn's message account (about 0.003 SOL) and the network fee. */

export type SolanaDestination = "stellar" | EvmChainId;

export interface SolanaSourceConfig {
  evm: EvmChainId[];
  stellar: boolean;
  relayer: boolean;
  maxUsdc: string | null;
  stellarMinUsdc: string;
}

interface Remembered {
  tx: string;
  to: SolanaDestination;
  at: number;
}

export function remember(t: Remembered | null): boolean {
  try {
    if (t) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(t));
    else window.localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    // Private mode or blocked storage: the transfer still works, it just cannot be resumed.
    return false;
  }
}

/** The Solana transfer this browser was following, if any. */
export function recallSolanaTransfer(): Remembered | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Remembered>;
    const to = v.to;
    return typeof v.tx === "string" &&
      SIGNATURE.test(v.tx) &&
      typeof to === "string" &&
      (to === "stellar" || isEvmChainId(to))
      ? { tx: v.tx, to, at: typeof v.at === "number" ? v.at : 0 }
      : null;
  } catch {
    return null;
  }
}

function parseAmount(input: string): bigint | null {
  const m = /^(\d{1,12})(?:\.(\d{1,6}))?$/.exec(input.trim());
  if (!m) return null;
  const v = BigInt(m[1] ?? "0") * 1_000_000n + BigInt((m[2] ?? "").padEnd(6, "0") || "0");
  return v > 0n ? v : null;
}

const solscan = (sig: string) => `https://solscan.io/tx/${sig}`;
const nameOf = (d: SolanaDestination) => (d === "stellar" ? "Stellar" : EVM_CHAINS[d].name);

/** The browser reaches Solana through our proxy: the public RPC refuses browser origins. */
function proxyConnection(): Connection {
  return new Connection(new URL("/api/solana-rpc", window.location.origin).toString(), {
    commitment: "confirmed",
  });
}

export interface RelayerAnswer {
  status?: string;
  hash?: string;
  reason?: string;
}

export function nextStellarDelivery(
  current: Delivery,
  answer: RelayerAnswer | null | undefined,
): Delivery {
  if (current.kind === "done" || current.kind === "stuck") {
    return current;
  }
  if (!answer) {
    return { kind: "idle" };
  }
  if (answer.status === "delivered" || (answer.status === "submitted" && Boolean(answer.hash))) {
    return { kind: "done", hash: answer.hash ?? null };
  }
  if (answer.status === "refused" || answer.status === "failed") {
    return {
      kind: "stuck",
      message: answer.reason ?? t("form.theMintCouldNotBe"),
    };
  }
  return { kind: "idle" };
}

export function SolanaBridgeForm({
  config,
  sourcePicker,
  onBusyChange,
  prefill,
  to: routeTo,
  onToChange,
  onOptions,
}: {
  /** The To tile's pick on the send screen; the form's own picker is hidden while it is given. */
  to?: string;
  onToChange?: (id: string) => void;
  onOptions?: (ids: readonly string[]) => void;
  config: SolanaSourceConfig;
  sourcePicker?: React.ReactNode;
  onBusyChange?: (busy: boolean) => void;
  /** What a link asked to have filled in. Applied once; never submits. */
  prefill?: DeepLink | null;
}) {
  const { connections, stellarKit, open: openWallets, sendSolana } = useWallets();
  const solana = connections.solana ?? null;
  const stellarAddress = connections.stellar?.address ?? null;

  const destinations = useMemo<SolanaDestination[]>(
    () => [...(config.stellar ? (["stellar"] as const) : []), ...config.evm],
    [config.stellar, config.evm],
  );
  const [to, setTo] = useState<SolanaDestination>(() =>
    firstTo(routeTo, destinations, destinations[0] ?? "stellar"),
  );
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [step, setStep] = useState<"idle" | "preparing" | "signing" | "confirming">("idle");
  const [error, setError] = useState<ClassifiedError | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [health, setHealth] = useState<CircleHealth | null>(null);

  // A burn on screen: its signature, where it went, when.
  const [sent, setSent] = useState<Remembered | null>(null);
  const [delivery, setDelivery] = useState<DeliveryView | null>(null);
  const [attest, setAttest] = useState<Attest>("unknown");
  const [stellarDelivery, setStellarDelivery] = useState<Delivery>({ kind: "idle" });
  const [recipientSeen, setRecipientSeen] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [saved, setSaved] = useState(true);
  const [pollError, setPollError] = useState(false);
  // The connected wallet's USDC, read from its token account. Null: not read, so no line shows.
  const balance = useUsdcBalance("solana", solana?.address ?? null, sent !== null);

  // A transfer this browser was following comes back on screen. It wins over a link's prefill: the
  // money already moving matters more than a new form.
  const prefillApplied = useRef(false);
  useEffect(() => {
    const r = recallSolanaTransfer();
    if (r && destinations.includes(r.to)) {
      prefillApplied.current = true;
      setTo(r.to);
      setSent(r);
    }
  }, [destinations]);

  // A link's fields go in once, and only if this form sends where the link says.
  useEffect(() => {
    if (!prefill || prefillApplied.current) return;
    prefillApplied.current = true;
    const fields = linkFields(prefill, destinations);
    if (fields.to) setTo(fields.to);
    if (fields.amount) setAmount(fields.amount);
    if (fields.recipient) setRecipient(fields.recipient);
  }, [prefill, destinations]);

  const chain = to === "stellar" ? null : EVM_CHAINS[to];
  const finished =
    sent !== null &&
    (sent.to === "stellar"
      ? stellarDelivery.kind === "done"
      : delivery?.status === "known" && delivery.state === "delivered");
  const pickTo = (id: SolanaDestination) => {
    setError(null);
    // Cleared, unless the address itself asked for this chain ("Switch to …").
    setRecipient(takeCarriedAddress(id));
    setTo(id);
  };
  useRouteSync<SolanaDestination>({
    to: routeTo,
    current: to,
    options: destinations,
    locked: step !== "idle" || (sent !== null && !finished),
    apply: pickTo,
    onToChange,
    onOptions,
  });

  useEffect(() => {
    onBusyChange?.(step !== "idle" || (sent !== null && !finished));
  }, [onBusyChange, step, sent, finished]);

  // Circle's quote for Solana to this EVM chain, refreshed while the form is open.
  useEffect(() => {
    if (!chain || sent) return;
    let cancelled = false;
    setHealth(null);
    const load = async () => {
      const h = await getRouteHealth(SOLANA_DOMAIN, chain.cctpDomainId);
      if (!cancelled) setHealth(h);
    };
    void load();
    const timer = setInterval(load, HEALTH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [chain, sent]);

  // An EVM-bound burn: follow Circle's delivery until it lands.
  useEffect(() => {
    if (!sent || sent.to === "stellar") return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const d = await getDelivery(sent.tx, SOLANA_DOMAIN);
      if (cancelled) return;
      setDelivery(d);
      if (d.status === "known" && d.state === "delivered") {
        remember(null);
        noteArrived(sent.tx);
        return;
      }
      timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sent]);

  // A Stellar-bound burn: ask Circle until it attests, then ask the relayer to finish the mint.
  const completing = useRef(false);
  const stellarDeliveryRef = useRef(stellarDelivery);
  stellarDeliveryRef.current = stellarDelivery;
  const isStellarTerminal = stellarDelivery.kind === "done" || stellarDelivery.kind === "stuck";

  useEffect(() => {
    if (!sent || sent.to !== "stellar") return;
    if (isStellarTerminal) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let consecutiveFailures = 0;
    const tx = sent.tx;
    async function tick() {
      try {
        const s = await fetch(`/api/solana-source/status?tx=${encodeURIComponent(tx)}`, {
          cache: "no-store",
        });
        if (!s.ok) {
          throw new Error(t("form.statusServiceAnswered", undefined, { status: String(s.status) }));
        }
        const body = (await s.json()) as {
          state?: Attest;
          delivered?: boolean;
          recipient?: string;
          refusal?: string;
        };
        if (cancelled) return;
        consecutiveFailures = 0;
        setPollError(false);
        const state: Attest = body.state ?? "unknown";
        setAttest(state);
        if (body.recipient) setRecipientSeen(body.recipient);
        if (state === "complete" && body.delivered) {
          setStellarDelivery({ kind: "done", hash: null });
          remember(null);
          noteArrived(tx);
          return;
        }
        if (state === "complete" && body.refusal) {
          setStellarDelivery({
            kind: "stuck",
            message: t("form.circleSMessageWasRefused", undefined, { refusal: body.refusal }),
          });
          return;
        }
        if (state === "complete" && config.relayer && !completing.current) {
          completing.current = true;
          setStellarDelivery({ kind: "completing" });
          try {
            const c = await fetch("/api/stellar-inbound/complete", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ src: SOLANA_DOMAIN, tx }),
            });
            const result = (await c.json()) as RelayerAnswer;
            const next = nextStellarDelivery(stellarDeliveryRef.current, result);
            setStellarDelivery(next);
            if (next.kind === "done") {
              remember(null);
              noteArrived(tx);
              return;
            }
            if (next.kind === "stuck") {
              return;
            }
          } catch {
            setStellarDelivery({ kind: "idle" });
          } finally {
            completing.current = false;
          }
        }
      } catch {
        completing.current = false;
        if (cancelled) return;
        consecutiveFailures += 1;
        if (shouldShowPollNotice(consecutiveFailures)) {
          setPollError(true);
        }
      }
      if (!cancelled) {
        const delay = nextPollDelay(consecutiveFailures);
        timer = setTimeout(tick, delay);
      }
    }
    void tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sent, isStellarTerminal, config.relayer]);

  const units = parseAmount(amount);
  const tier = health?.tiers.standard ?? null;
  const plan: FeePlan | null = useMemo(
    () =>
      chain && units !== null && tier
        ? planEvmFee({
            amount: units,
            tier,
            destination: chain,
            xebraFee: flatFeeFor(chain.cctpDomainId, units),
          })
        : null,
    [chain, units, tier],
  );
  const routeDown = chain !== null && (health?.status === "down" || (health !== null && !tier));
  const downReason = health?.reasons[0];
  const quoteError = routeDown
    ? downReason
      ? t("form.routeDownReason", undefined, {
          source: "Solana",
          to: chain?.name ?? "",
          reason: downReason,
        })
      : t("form.routeDown", undefined, { source: "Solana", to: chain?.name ?? "" })
    : plan && !plan.ok && plan.kind === "cap"
      ? plan.reason
      : null;

  // What the relayer completes, plus Xebra's fee on top of the burn.
  const stellarMin = amountForBurn(
    STELLAR_CCTP_DOMAIN,
    parseAmount(config.stellarMinUsdc) ?? 1_000_000n,
  );
  const cap = config.maxUsdc !== null ? parseAmount(config.maxUsdc) : null;
  const amountError =
    amount.trim() === ""
      ? null
      : units === null
        ? t("form.enterAnAmountOfUsdc")
        : balance !== null && units > balance
          ? balance === 0n
            ? t("form.youHaveNoUsdcOn")
            : t("form.youHaveUsdcSendThat", undefined, { balance: formatUsdc6(balance) })
          : cap !== null && units > cap
            ? t("form.theLimitIsUsdcPer", undefined, { maxUsdc: config.maxUsdc ?? "" })
            : to === "stellar" && units < stellarMin
              ? t("form.sendAtLeastUsdcTo", undefined, { stellarMin: formatUsdc6(stellarMin) })
              : plan && !plan.ok && plan.kind !== "cap"
                ? plan.reason
                : null;

  const recipientOk =
    to === "stellar"
      ? readStellarRecipient(recipient) !== null
      : chain !== null && checkAddressOn(chain, recipient.trim()).ok;
  const recipientError =
    recipient.trim() === "" || recipientOk
      ? null
      : to === "stellar"
        ? STELLAR_RECIPIENT_INVALID
        : chain
          ? (checkAddressOn(chain, recipient.trim()).error ??
            t("form.thatIsNotAAddress", undefined, { chainName: chain.name }))
          : null;

  const priced = to === "stellar" ? units !== null : plan?.ok === true && !routeDown;
  // Into Stellar: can the account hold USDC? Asked when the address is whole, before any signing.
  const receive = useStellarReceiveCheck(
    recipient,
    to === "stellar",
    units !== null ? Number(units) / 1e6 : undefined,
  );
  const canSend =
    !receive.blocks &&
    solana !== null &&
    units !== null &&
    amountError === null &&
    recipientOk &&
    priced &&
    step === "idle";

  async function send() {
    if (!solana || units === null) return;
    setError(null);
    setStep("preparing");
    try {
      // Only this request, before anything is signed, may time out as "nothing was sent".
      const built = await fetchBeforeSigning<{ transaction?: string; error?: string }>(
        "/api/solana-source/build",
        {
          sender: solana.address,
          amount: amount.trim(),
          recipient: recipient.trim(),
          chain: to,
          maxFee: plan?.ok ? plan.maxFee.toString() : "0",
        },
      );
      if (built.timedOut) {
        reportError("solana prepare timed out", BUILD_TIMED_OUT.raw);
        setError(BUILD_TIMED_OUT);
        return;
      }
      const { res, body } = built;
      if (!res.ok || !body?.transaction) {
        const classified = classifyWalletError(body?.error ?? t("form.couldNotPrepareTheTransfer"));
        reportError("solana prepare failed", classified.raw);
        setError(classified);
        // A fee that moved is shown again from a fresh quote before anything is signed.
        if (res.status === 409 && chain) {
          setHealth(await getRouteHealth(SOLANA_DOMAIN, chain.cctpDomainId));
        }
        return;
      }
      setStep("signing");
      const tx = await sendSolana(body.transaction);
      // Remembered before it is confirmed: a burn that lands while this tab waits must not be lost.
      const record: Remembered = { tx, to, at: Date.now() };
      const savedOk = remember(record);
      setSaved(savedOk);
      noteSent({
        tx,
        from: "solana",
        to,
        sender: solana.address,
        receiver: recipient.trim(),
        amount: gets,
        at: record.at,
        href: `/claim?tx=${encodeURIComponent(tx)}&src=${SOLANA_DOMAIN}`,
      });
      setStep("confirming");
      try {
        await waitForSignature(proxyConnection(), tx);
      } catch (err) {
        const text = err instanceof Error ? err.message : String(err);
        if (/rejected transaction/.test(text)) {
          // It landed and failed: nothing was burned, so there is nothing to follow.
          remember(null);
          throw err;
        }
        // Not seen in time is not failed; the receipt keeps asking Circle about it.
      }
      setDelivery(null);
      setAttest("unknown");
      setStellarDelivery({ kind: "idle" });
      setSent(record);
    } catch (err) {
      const classified = classifyWalletError(err);
      reportError("solana burn failed", classified.raw);
      setError(classified);
    } finally {
      setStep("idle");
    }
  }

  function startOver() {
    remember(null);
    setReviewing(false);
    setSaved(true);
    completing.current = false;
    setSent(null);
    setDelivery(null);
    setAttest("unknown");
    setStellarDelivery({ kind: "idle" });
    setRecipientSeen(null);
    setClaimError(null);
    setError(null);
    setAmount("");
    setPollError(false);
  }

  async function claim() {
    if (!sent || !stellarKit || !stellarAddress) return;
    setClaimError(null);
    setClaiming(true);
    try {
      const r = await claimOnStellar(
        stellarKit,
        stellarAddress,
        sent.tx,
        "/api/solana-source/claim",
      );
      setStellarDelivery({ kind: "done", hash: r.delivered ? null : r.hash });
      remember(null);
      noteArrived(sent.tx);
    } catch (err) {
      setClaimError(reportError("solana claim on stellar failed", err));
    } finally {
      setClaiming(false);
    }
  }

  const heading = (
    <h2 id="bridge-heading" className="sr-only">
      {t("form.bridgeHeading", undefined, { source: "Solana", to: nameOf(to) })}
    </h2>
  );

  // What the person sees they get, from the same figures the burn is built from.
  const stellarFee = units !== null ? flatFeeFor(STELLAR_CCTP_DOMAIN, units) : null;
  const gets =
    to === "stellar"
      ? units !== null && stellarFee !== null && amountError === null
        ? formatUsdc6(units > stellarFee ? units - stellarFee : 0n)
        : null
      : plan?.ok && !routeDown
        ? formatUsdc6(plan.received)
        : null;
  const figures = {
    got: gets,
    paid: units !== null ? formatUsdc6(units) : null,
    fees:
      to === "stellar"
        ? stellarFee !== null
          ? formatUsdc6(stellarFee)
          : null
        : plan?.ok
          ? formatUsdc6(plan.fee)
          : null,
  };

  if (sent) {
    if (sent.to === "stellar") {
      return (
        <>
          {heading}
          <SendBody>
            <Progress
              digest={sent.tx}
              from="solana"
              sourceName="Solana"
              burnUrl={solscan(sent.tx)}
              attest={attest}
              delivery={stellarDelivery}
              relayerEnabled={config.relayer}
              recipient={recipientSeen}
              address={recipient.trim()}
              figures={figures}
              stellarAddress={stellarAddress}
              claiming={claiming}
              claimError={claimError}
              onClaim={claim}
              onConnectStellar={() => openWallets(["stellar"])}
              onRetry={() => setStellarDelivery({ kind: "idle" })}
              onReset={startOver}
              notices={
                pollError ? (
                  <Notice tone="info" title={t("form.weCanTReachThe")} className="mt-3">
                    {t("form.yourTransferIsSafeOn")}
                  </Notice>
                ) : null
              }
            />
          </SendBody>
        </>
      );
    }
    const evm = EVM_CHAINS[sent.to];
    const early =
      delivery?.status === "known" &&
      delivery.state === "claimable" &&
      Date.now() - sent.at < CLAIM_GRACE_MS;
    const shown: DeliveryView | null = early
      ? { status: "known", state: "forwarding", forwardTxHash: null, reason: null }
      : delivery;
    return (
      <>
        {heading}
        <SendBody>
          <ForwardedProgress
            from="solana"
            sourceName="Solana"
            tx={sent.tx}
            burnUrl={solscan(sent.tx)}
            delivery={shown}
            destination={{
              id: sent.to,
              name: evm.name,
              explorerTxUrl: (hash) => explorerTxUrl(evm, hash),
              claimCost: evm.claimCost,
            }}
            claimHref={`/claim?tx=${encodeURIComponent(sent.tx)}&src=${SOLANA_DOMAIN}`}
            eta="This usually takes a minute or two."
            address={recipient.trim()}
            figures={figures}
            saved={saved}
            onReset={startOver}
          />
        </SendBody>
      </>
    );
  }

  const label =
    step === "preparing"
      ? t("form.preparing")
      : step === "signing"
        ? t("form.confirmInYourWallet")
        : step === "confirming"
          ? t("form.waitingForSolana")
          : t("form.payUsdc", undefined, {
              amount: units !== null ? formatUsdc6(units) : amount.trim(),
            });

  const errorNotice = error && (
    <ErrorNotice
      error={fromClassified(error, { wallet: solana?.walletName, chain: "Solana" })}
      className="mt-5"
    />
  );

  if (reviewing) {
    return (
      <>
        {heading}
        <SendBody>
          <ReviewScreen
            from="solana"
            to={to}
            address={recipient.trim()}
            rows={
              to === "stellar"
                ? units !== null && stellarFee !== null
                  ? [
                      {
                        label: t("form.youPay"),
                        value: (
                          <>
                            <CoinLogo /> {formatUsdc6(units)} USDC
                          </>
                        ),
                      },
                      { label: t("form.xebraFee"), value: `− ${formatUsdc6(stellarFee)} USDC` },
                      { label: t("form.deliveryFee"), value: t("form.noneIntoStellar") },
                    ]
                  : []
                : plan?.ok && units !== null
                  ? feeRows(units, plan)
                  : []
            }
            receive={{ amount: gets }}
            after={[
              { label: t("form.networkFee"), value: t("form.solNetworkFee"), wrap: true },
              to === "stellar"
                ? {
                    label: t("form.onStellar"),
                    value: config.relayer
                      ? t("form.xebraFinishesItForThem")
                      : t("form.youFinishItFromA"),
                    wrap: true,
                  }
                : {
                    label: t("form.on", undefined, { to: nameOf(to) }),
                    value: t("form.circleDeliversItTheyNeed", undefined, {
                      gas: chain?.nativeCurrency.symbol ?? "gas",
                    }),
                    wrap: true,
                  },
              ...(to === "stellar"
                ? []
                : [{ label: t("form.arrivesIn"), value: t("form.aMinuteOrTwo") }]),
            ]}
            result={
              quoteError
                ? { tone: "no", title: t("form.couldNotPriceThisTransfer"), text: quoteError }
                : priced
                  ? {
                      tone: "info",
                      title: t("form.readyToSend"),
                      text:
                        to === "stellar"
                          ? config.relayer
                            ? t("form.itIsCheckedThenXebra")
                            : t("form.itIsCheckedThenYou")
                          : t("form.circleMovesItTo", undefined, { to: nameOf(to) }),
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
        </SendBody>
      </>
    );
  }

  return (
    <>
      {heading}
      <SendBody>
        {sourcePicker}

        {routeTo === undefined && destinations.length > 1 && (
          <div className="field">
            <PickerLabel>{t("form.sendTo")}</PickerLabel>
            <ChainPicker<Chain>
              legend={t("form.destinationChain")}
              name="solana-destination-chain"
              options={destinations.map((id) => ({ id, name: nameOf(id) }))}
              value={to}
              onChange={(id) => pickTo(id as SolanaDestination)}
              disabled={step !== "idle"}
            />
          </div>
        )}

        <AmountField
          id="solana-amount"
          hint={
            config.maxUsdc !== null
              ? t("form.upToUsdcPerTransfer", undefined, { maxUsdc: config.maxUsdc ?? "" })
              : undefined
          }
          value={amount}
          onChange={(v) => {
            setAmount(v);
            setError(null);
          }}
          error={amountError ?? undefined}
          balance={
            balance !== null
              ? { text: formatUsdc6(balance), onMax: () => setAmount(unitsToInput(balance, 6)) }
              : undefined
          }
        />

        <AddressField
          id="solana-recipient"
          label={t("form.theirAddress", undefined, { to: nameOf(to) })}
          value={recipient}
          onChange={(v) => {
            setRecipient(v);
            setError(null);
          }}
          placeholder={to === "stellar" ? STELLAR_RECIPIENT_PLACEHOLDER : "0x…"}
          disabled={step !== "idle"}
          receiver={{
            to,
            from: "solana",
            options: destinations,
            error: recipientError,
            ok: recipientOk && !receive.blocks,
            onSwitch: onToChange,
          }}
        >
          {recipientError === null &&
            to === "stellar" &&
            readStellarRecipient(recipient)?.muxed && (
              <p className="hint">{stellarRecipientHint(recipient)}</p>
            )}
          {to === "stellar" && <StellarReceiveLine check={receive.check} />}
        </AddressField>

        <TheyGet
          value={gets}
          pending={
            units === null || amountError !== null || quoteError !== null || to === "stellar"
              ? "—"
              : "…"
          }
          htmlFor="solana-amount"
        />

        {quoteError && (
          <Notice tone="alarm" title={t("form.couldNotPriceThisTransfer")} className="mb-5">
            {quoteError}
          </Notice>
        )}
        {errorNotice}

        <SendCta
          disabled={solana !== null && !canSend}
          onClick={solana ? () => setReviewing(true) : () => openWallets(["solana"])}
        >
          {solana ? t("form.continue") : t("form.connectWalletToContinue")}
        </SendCta>
      </SendBody>
    </>
  );
}
