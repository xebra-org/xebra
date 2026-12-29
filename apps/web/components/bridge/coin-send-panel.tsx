"use client";

import { TransactionBuilder } from "@stellar/stellar-sdk";
import { type Coin, type Quote, type TransferBuild, createXebraClient } from "@xebra/sdk";
import { EVM_CHAINS, type EvmChain, checkAddressOn, parseOftAmount } from "@xebra/sdk/core";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import type { Hex } from "viem";
import { UncertainSubmitError, submitSigned, waitForTx } from "../../lib/cctp-bridge";
import { readCoinBalance } from "../../lib/coin-balance";
import { movingStep, scanUrl as scanLink, submitFeeAfter, weiToHex } from "../../lib/coin-send";
import { env } from "../../lib/env";
import { ensureChain, sendTransaction, waitForReceipt } from "../../lib/evm-rpc";
import { reportError } from "../../lib/format-error";
import { t } from "../../lib/i18n";
import { unitsToInput } from "../../lib/max-amount";
import { noteArrived, noteSent } from "../../lib/my-transfers";
import {
  STELLAR_RECIPIENT_INVALID,
  STELLAR_RECIPIENT_PLACEHOLDER,
  readStellarRecipient,
  stellarRecipientHint,
} from "../../lib/stellar-recipient";
import { stellarRpc } from "../../lib/stellar-rpc";
import { Notice } from "../ui/notice";
import { useWallets } from "../wallet/wallet-provider";
import {
  AddressField,
  AmountField,
  CoinLogo,
  MovingScreen,
  ReviewScreen,
  SendBody,
  SendCta,
  TheyGet,
  layerZeroMovingCopy,
  layerZeroWindow,
} from "./send-ui";

/**
 * Sends a coin that is not USDC (USDT0, PYUSD, USDe or sUSDe) between Stellar and an EVM chain, over
 * LayerZero. Priced and built by Xebra's own API (`/v1/quote`, `/v1/transfers` with `coin`), which
 * checks the receiver before anything is signed. The wallet signs the steps in order: an approval
 * where the coin needs one, the send (which is the issuer's own contract: Xebra holds nothing), then
 * Xebra's fee in the same coin. The page then follows the send on LayerZero Scan through
 * `/v1/transfers/{chain}/{tx}?coin=`.
 *
 * It stands in for a bridge form while a coin other than USDC is chosen; the forms themselves are
 * for Circle's USDC and are not changed.
 */

const DECLINED = /reject|denied|cancel/i;
const POLL_MS = 20_000;

interface Sent {
  tx: string;
  /** Null while Xebra's fee is still being paid. */
  feePaid: boolean | null;
}

function CoinSendInner({
  from,
  to,
  coin,
  initialAmount = "5",
  initialRecipient = "",
  header,
  onBusyChange,
}: {
  from: string;
  to: string;
  coin: Exclude<Coin, "USDC">;
  /** What was typed before this coin was chosen. */
  initialAmount?: string;
  initialRecipient?: string;
  header?: React.ReactNode;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { connections, stellarKit, open: openWallets } = useWallets();
  const fromStellar = from === "stellar";
  const source: EvmChain | undefined = fromStellar
    ? undefined
    : (EVM_CHAINS as Record<string, EvmChain | undefined>)[from];
  const dest: EvmChain | undefined = fromStellar
    ? (EVM_CHAINS as Record<string, EvmChain | undefined>)[to]
    : undefined;
  const destName = dest?.name ?? "Stellar";
  const sourceName = source?.name ?? "Stellar";
  const sender = fromStellar
    ? (connections.stellar?.address ?? null)
    : (connections.evm?.address ?? null);
  const evm = connections.evm ?? null;

  const client = useMemo(
    () =>
      createXebraClient({
        baseUrl: typeof window === "undefined" ? "" : window.location.origin,
        timeoutMs: 60_000,
      }),
    [],
  );

  const [amount, setAmount] = useState(initialAmount);
  const [recipient, setRecipient] = useState(initialRecipient);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  /** Counts the times "Try again" asked for the price. */
  const [asked, setAsked] = useState(0);
  /** What the wallet holds of the coin, in 6-decimal units. Null: not read. */
  const [balance, setBalance] = useState<bigint | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; declined: boolean; retry: boolean } | null>(
    null,
  );
  const [sent, setSent] = useState<Sent | null>(null);
  const [state, setState] = useState<string>("pending");
  const [reviewing, setReviewing] = useState(false);

  const recipientOk = dest
    ? checkAddressOn(dest, recipient).ok
    : readStellarRecipient(recipient) !== null;
  const amountOk = /^\d{1,12}(\.\d{1,6})?$/.test(amount.trim()) && Number(amount) > 0;
  const over = amountOk && balance !== null && parseOftAmount(amount.trim(), 6) > balance;
  const busy = step !== null || sent !== null;

  const sentTx = sent?.tx;
  // Read again after a send: the wallet holds less then.
  // biome-ignore lint/correctness/useExhaustiveDependencies: sentTx is there to read again
  useEffect(() => {
    setBalance(null);
    if (!sender) return;
    const stop = new AbortController();
    readCoinBalance({
      coin,
      chain: from,
      owner: sender,
      horizonUrl: env.horizonUrl,
      networkPassphrase: env.stellarNetworkPassphrase,
      signal: stop.signal,
    }).then((held) => {
      if (!stop.signal.aborted) setBalance(held);
    });
    return () => stop.abort();
  }, [coin, from, sender, sentTx]);

  useEffect(() => {
    onBusyChange?.(busy);
    return () => onBusyChange?.(false);
  }, [busy, onBusyChange]);

  // Priced as the API prices it, a moment after typing stops.
  // biome-ignore lint/correctness/useExhaustiveDependencies: asked is there to ask again
  useEffect(() => {
    setQuote(null);
    setQuoteError(null);
    if (!amountOk) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      client
        .quote({
          from: from as never,
          to: to as never,
          amount: amount.trim(),
          coin,
          ...(sender ? { sender } : {}),
        })
        .then((q) => {
          if (!cancelled) setQuote(q);
        })
        .catch((err: unknown) => {
          if (!cancelled) setQuoteError(err instanceof Error ? err.message : String(err));
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [client, from, to, amount, amountOk, coin, sender, asked]);

  // After the send: follow it on LayerZero Scan until it arrives.
  useEffect(() => {
    if (!sent || state === "delivered" || state === "failed") return;
    let cancelled = false;
    const tick = async () => {
      try {
        const status = await client.getTransfer(from as never, sent.tx, { coin });
        if (status.state === "delivered") noteArrived(sent.tx);
        if (!cancelled) setState(status.state);
      } catch {
        // Not seen yet, or LayerZero Scan cannot be read: neither says the send failed.
      }
    };
    void tick();
    const timer = setInterval(tick, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [client, from, coin, sent, state]);

  /** Lists the send under "Recent transfers". */
  function list(tx: string, address: string) {
    noteSent({
      tx,
      from,
      to,
      sender: address,
      receiver: recipient.trim(),
      amount: quote?.recipientGets ?? null,
      coin,
      at: Date.now(),
      href: scanLink(tx),
    });
  }

  async function signAndSendStellar(steps: TransferBuild["steps"], address: string) {
    if (!stellarKit) throw new Error("Connect a Stellar wallet first.");
    // Both are signed before either is sent: they are numbered one after the other.
    const signed: { id: string; xdr: string; passphrase: string }[] = [];
    for (const s of steps) {
      if (s.tx.kind !== "stellar") throw new Error("Unexpected transaction for a Stellar wallet.");
      setStep(
        s.id === "fee" ? "Confirm Xebra's fee in your wallet" : "Confirm the send in your wallet",
      );
      try {
        const { signedTxXdr } = await stellarKit.signTransaction(s.tx.xdr, {
          networkPassphrase: s.tx.networkPassphrase,
          address,
        });
        signed.push({ id: s.id, xdr: signedTxXdr, passphrase: s.tx.networkPassphrase });
      } catch (err) {
        // The fee is Xebra's, not the send's: declining it does not stop the send.
        if (s.id === "fee") break;
        throw err;
      }
    }
    const server = stellarRpc(env.sorobanRpcUrl);
    let hash: string | null = null;
    let landed = Promise.resolve();
    let feePaid = false;
    for (const s of signed) {
      const tx = TransactionBuilder.fromXDR(s.xdr, s.passphrase);
      if (s.id === "send") {
        setStep("Sending");
        const r = await submitSigned(server, tx, "send", address, { horizonUrl: env.horizonUrl });
        hash = r.txHash;
        setSent({ tx: hash, feePaid: null });
        setStep("Waiting for Stellar to confirm it");
        landed = waitForTx({ horizonUrl: env.horizonUrl }, hash);
        try {
          await landed;
        } catch (err) {
          // Refused by the network after all: there is nothing on the way to follow. Any other
          // failure only means Stellar could not be asked in time, and the send is still followed.
          if (err instanceof Error && err.message.includes("was included in a ledger but failed")) {
            setSent(null);
            throw new Error("Stellar turned the send down. Nothing has moved.", { cause: err });
          }
        }
        list(hash, address);
      } else if (s.id === "fee" && hash) {
        const confirmed = landed;
        setStep("Paying Xebra's fee");
        try {
          await submitFeeAfter(
            () => confirmed,
            () => submitSigned(server, tx, "fee", address, { horizonUrl: env.horizonUrl }),
          );
          feePaid = true;
        } catch (err) {
          console.warn("xebra fee not sent", err);
        }
      }
    }
    if (hash) setSent({ tx: hash, feePaid });
  }

  async function signAndSendEvm(steps: TransferBuild["steps"], address: string) {
    const provider = evm?.provider;
    if (!provider || !source) throw new Error("Connect an EVM wallet first.");
    let hash: string | null = null;
    let feePaid = false;
    for (const s of steps) {
      if (s.tx.kind !== "evm") throw new Error("Unexpected transaction for an EVM wallet.");
      const tx = {
        from: address,
        to: s.tx.to,
        data: s.tx.data as Hex,
        chainId: s.tx.chainId,
        ...(s.tx.value !== "0" ? { value: weiToHex(s.tx.value) } : {}),
      };
      if (s.id === "approve") {
        setStep("Approve the amount in your wallet");
        const approval = await sendTransaction(provider, tx);
        setStep(`Waiting for ${source.name} to confirm the approval`);
        if ((await waitForReceipt(provider, approval, { timeoutMs: 10 * 60_000 })) !== "success") {
          throw new Error(`The approval was reverted on ${source.name}. Nothing was sent.`);
        }
      } else if (s.id === "send") {
        setStep("Confirm the send in your wallet");
        hash = await sendTransaction(provider, tx);
        // From here it is out and cannot be recalled.
        setSent({ tx: hash, feePaid: null });
        list(hash, address);
      } else if (s.id === "fee") {
        setStep("Confirm Xebra's fee in your wallet");
        try {
          await sendTransaction(provider, tx);
          feePaid = true;
        } catch (err) {
          console.warn("xebra fee not sent", err);
        }
      }
    }
    if (hash) setSent({ tx: hash, feePaid });
  }

  async function send() {
    if (!sender) {
      openWallets([fromStellar ? "stellar" : "evm"]);
      return;
    }
    setError(null);
    try {
      if (source && evm?.provider) {
        setStep(`Switch your wallet to ${source.name}`);
        await ensureChain(evm.provider, source);
      }
      setStep("Preparing the send");
      const build = await client.createTransfer({
        from: from as never,
        to: to as never,
        amount: amount.trim(),
        coin,
        sender,
        recipient: recipient.trim(),
        ...(quote ? { maxTotalFee: quote.fees.total } : {}),
      });
      if (fromStellar) await signAndSendStellar(build.steps, sender);
      else await signAndSendEvm(build.steps, sender);
    } catch (err) {
      const text = reportError("coin send failed", err);
      // A send that may have gone out is not offered again: a second one would be paid twice.
      setError({
        text,
        declined: DECLINED.test(text),
        retry: !(err instanceof UncertainSubmitError),
      });
    } finally {
      setStep(null);
    }
  }

  if (sent) {
    const takes = layerZeroWindow(from, to);
    const copy = layerZeroMovingCopy({
      done: movingStep(state),
      takes,
      scanUrl: scanLink(sent.tx),
    });
    return (
      <MovingScreen
        coin={coin}
        lede={`${quote?.amount ?? amount.trim()} ${coin} from ${sourceName} to ${destName}.`}
        steps={copy.steps}
        done={movingStep(state)}
        nowLine={
          state === "failed"
            ? "LayerZero could not deliver it yet. Your coins are not lost."
            : copy.nowLine
        }
        stuck={copy.stuck}
      >
        {sent.feePaid === null && step && <p className="hint">{step}</p>}
        {sent.feePaid === false && (
          <p className="hint">Xebra&rsquo;s fee was not paid. The send is not affected.</p>
        )}
        <p className="hint">
          <a href={scanLink(sent.tx)} target="_blank" rel="noreferrer">
            Follow it on LayerZero Scan
          </a>
        </p>
        {(state === "delivered" || state === "failed") && (
          <button
            type="button"
            className="primary mt-3"
            onClick={() => {
              setSent(null);
              setState("pending");
              setReviewing(false);
            }}
          >
            Send again
          </button>
        )}
      </MovingScreen>
    );
  }

  const canSend = amountOk && !over && recipientOk && quote !== null && step === null;
  const errorNotice = error && (
    <Notice
      tone={error.declined ? "info" : "alarm"}
      title={error.declined ? "Wallet request cancelled" : "Could not send"}
      className="mt-5"
    >
      {error.text}
      {error.retry && !error.declined && (
        <div className="mt-3">
          <button type="button" className="sm" onClick={send} disabled={!canSend}>
            {t("error.retry")}
          </button>
        </div>
      )}
    </Notice>
  );
  const gas = quote?.fees.network;

  if (reviewing) {
    return (
      <ReviewScreen
        from={from}
        to={to}
        address={recipient.trim()}
        rows={
          quote
            ? [
                {
                  label: "You pay",
                  value: (
                    <>
                      <CoinLogo coin={coin} /> {quote.amount} {coin}
                    </>
                  ),
                },
                { label: "Xebra fee", value: `− ${quote.fees.xebra} ${coin}` },
              ]
            : []
        }
        receive={{ amount: quote ? quote.recipientGets : null, coin }}
        after={[
          {
            label: "LayerZero fee",
            value: gas ? `about ${gas.amount} ${gas.token}, in your wallet` : "In your wallet",
            wrap: true,
          },
          { label: "Arrives in", value: `Usually ${layerZeroWindow(from, to)}`, wrap: true },
        ]}
        result={
          quoteError
            ? { tone: "no", title: "Could not price this send", text: quoteError }
            : quote
              ? {
                  tone: "info",
                  title: "Ready to send",
                  text: `${coin} moves over LayerZero, run by the coin's issuer. Xebra never holds it.`,
                }
              : undefined
        }
        payLabel={
          !sender
            ? fromStellar
              ? "Connect a Stellar wallet"
              : "Connect an EVM wallet"
            : (step ?? `Pay ${quote?.amount ?? amount.trim()} ${coin}`)
        }
        onPay={send}
        onBack={() => setReviewing(false)}
        busy={step !== null}
        payDisabled={sender ? !canSend : false}
      >
        {sender && step === null && (
          <p className="hint">
            Your wallet asks up to {fromStellar ? "two" : "three"} times:{" "}
            {fromStellar ? "" : "an approval, "}
            the send, then Xebra&rsquo;s fee.
          </p>
        )}
        {errorNotice}
      </ReviewScreen>
    );
  }

  return (
    <>
      {header}
      <AmountField
        id="coin-send-amount"
        value={amount}
        onChange={setAmount}
        coin={coin}
        error={
          amount.trim() !== "" && !amountOk
            ? "Enter an amount greater than zero, with up to 6 decimals."
            : over && balance !== null
              ? balance === 0n
                ? `You have no ${coin} on ${sourceName}.`
                : `You have ${unitsToInput(balance, 6)} ${coin}. Send that or less.`
              : undefined
        }
        balance={
          balance === null
            ? undefined
            : {
                text: unitsToInput(balance, 6),
                onMax: balance > 0n ? () => setAmount(unitsToInput(balance, 6)) : undefined,
              }
        }
        hint={`Xebra's fee comes out of it. LayerZero's fee is paid on top, in ${
          fromStellar ? "XLM" : (source?.nativeCurrency.symbol ?? "the gas coin")
        }.`}
        disabled={busy}
      />

      <AddressField
        id="coin-send-recipient"
        label={`Their ${destName} address`}
        value={recipient}
        onChange={setRecipient}
        placeholder={dest ? "0x…" : STELLAR_RECIPIENT_PLACEHOLDER}
        describedBy="coin-send-recipient-note"
        disabled={busy}
        receiver={{
          to,
          from,
          error:
            recipient.trim() !== "" && !recipientOk
              ? dest
                ? `That is not a valid ${destName} address, or it is a contract that cannot hold ${coin}.`
                : STELLAR_RECIPIENT_INVALID
              : null,
          ok: recipientOk,
        }}
      >
        <p className="hint" id="coin-send-recipient-note">
          {dest
            ? `Any ${destName} wallet address. Check it carefully: a send cannot be reversed.`
            : `${stellarRecipientHint(recipient, coin)} Without it the send is refused before you sign.`}
        </p>
      </AddressField>

      <TheyGet
        value={quote ? quote.recipientGets : null}
        coin={coin}
        pending={amountOk && !quoteError ? "…" : "—"}
        htmlFor="coin-send-amount"
      />

      {quoteError && amountOk && (
        <Notice tone="alarm" title="Cannot price this" className="mb-5">
          {quoteError}
          <div className="mt-3">
            <button type="button" className="sm" onClick={() => setAsked((n) => n + 1)}>
              {t("error.retry")}
            </button>
          </div>
        </Notice>
      )}

      {errorNotice}

      <SendCta
        disabled={sender ? !canSend : false}
        onClick={
          sender ? () => setReviewing(true) : () => openWallets([fromStellar ? "stellar" : "evm"])
        }
      >
        {sender ? "Continue" : "Connect wallet to continue"}
      </SendCta>
    </>
  );
}

export function CoinSendPanel(props: React.ComponentProps<typeof CoinSendInner>) {
  return (
    <SendBody>
      <CoinSendInner {...props} />
    </SendBody>
  );
}
