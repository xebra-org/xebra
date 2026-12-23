"use client";

import { useEffect, useState } from "react";
import { Notice } from "../../components/ui/notice";
import { useWallets } from "../../components/wallet/wallet-provider";
import { reportError } from "../../lib/format-error";
import { t } from "../../lib/i18n";
import { rich } from "../../lib/i18n/rich";
import { relayToSui, suiRelayAvailable } from "../../lib/stellar-sui-relay";
import { signAndExecuteSui } from "../../lib/wallets/sui";

/** What `/api/attestation` reads from a Sui-bound message. */
export interface SuiClaimTarget {
  /** The Sui address the USDC is minted to. */
  recipient: string;
  /** What lands with the recipient, as a decimal string in USDC. */
  receivedUsdc: string;
}

type Built =
  | { status: "ready"; transaction: string; recipient: string; receivedUsdc: string }
  | { status: "already-minted" }
  | { status: "paused"; error: string };

/**
 * The Sui half of `/claim`: mint a transfer that was sent to Sui, from any Sui wallet.
 *
 * Circle's Forwarding Service does not deliver to Sui, so this is not a fallback for a failed
 * delivery; it is how every transfer into Sui ends. One wallet prompt: the server builds Circle's
 * mint (`/api/sui-mint/build`), having already run it once without executing it, and the wallet
 * signs and submits it. The signer pays a little SUI for gas and gets nothing else; the USDC goes to
 * the address the burn named.
 */
export function SuiClaim({
  message,
  attestation,
  target,
  stellarTx,
}: {
  message: string;
  attestation: string;
  target: SuiClaimTarget;
  /**
   * The Stellar burn, when the transfer started on Stellar. Xebra's relayer can then finish it and
   * pay the gas, so the person needs no Sui wallet at all.
   */
  stellarTx?: string | undefined;
}) {
  const { sui: signer, open } = useWallets();
  const account = signer?.account ?? null;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [digest, setDigest] = useState<string | null>(null);
  const [alreadyMinted, setAlreadyMinted] = useState(false);
  const [relayOffered, setRelayOffered] = useState(false);

  useEffect(() => {
    if (!stellarTx) return;
    let cancelled = false;
    void suiRelayAvailable().then((on) => {
      if (!cancelled) setRelayOffered(on);
    });
    return () => {
      cancelled = true;
    };
  }, [stellarTx]);

  /** Asks Xebra's relayer to mint it and pay the gas. Nothing to sign. */
  async function relay() {
    if (!stellarTx) return;
    setError(null);
    setBusy(t("claim.sui.relaying"));
    try {
      const r = await relayToSui(stellarTx);
      if (r.status === "known" && r.state === "delivered") {
        if (r.forwardTxHash) setDigest(r.forwardTxHash);
        else setAlreadyMinted(true);
      } else if (r.status === "known" && r.state === "claimable") {
        setRelayOffered(false);
        setError(
          r.reason
            ? t("claim.sui.relayFailedReason", undefined, { reason: r.reason })
            : t("claim.sui.relayFailed"),
        );
      } else {
        setError(t("claim.sui.unreachable"));
      }
    } finally {
      setBusy(null);
    }
  }

  async function claim() {
    if (!signer || !account) return;
    setError(null);
    try {
      setBusy(t("claim.checking"));
      const res = await fetch("/api/sui-mint/build", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sender: account.address, message, attestation }),
      });
      const body = (await res.json().catch(() => ({}))) as Partial<Built> & { error?: string };
      if (body.status === "already-minted") {
        setAlreadyMinted(true);
        return;
      }
      if (body.status !== "ready" || !body.transaction) {
        throw new Error(
          body.error ?? t("claim.serverAnswered", undefined, { status: String(res.status) }),
        );
      }
      // The recipient Circle signed for, read again by the server. Never sign a mint that says
      // anything different from what this page showed.
      if (body.recipient !== target.recipient) {
        throw new Error(t("claim.recipientMismatch"));
      }
      setBusy(t("claim.confirmWallet"));
      setDigest(await signAndExecuteSui(signer.wallet, account, body.transaction));
    } catch (err) {
      setError(reportError("claim failed", err));
    } finally {
      setBusy(null);
    }
  }

  if (alreadyMinted) {
    return (
      <Notice tone="signal" title={t("claim.alreadyMinted.title")}>
        {t("claim.sui.already")}
      </Notice>
    );
  }

  if (digest) {
    return (
      <Notice tone="signal" title={t("claim.minted")}>
        <p className="break-all font-mono text-[0.75rem] text-bone/60">{digest}</p>
        <a
          href={`https://suiscan.xyz/mainnet/tx/${digest}`}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-block text-[0.8125rem] text-signal underline underline-offset-2"
        >
          {t("claim.viewSuiscan")}
        </a>
      </Notice>
    );
  }

  return (
    <>
      <Notice tone="signal" title={t("claim.sui.ready.title")}>
        {rich("claim.sui.ready.body", {
          amount: target.receivedUsdc,
          recipient: <span className="break-all font-mono text-[0.75rem]">{target.recipient}</span>,
        })}
      </Notice>

      {relayOffered && (
        <>
          <button
            type="button"
            onClick={relay}
            disabled={Boolean(busy)}
            className="w-full rounded-tray bg-bone px-4 py-3 font-semibold text-obsidian transition-all duration-200 ease-haptic hover:bg-bone/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-bone/10 disabled:text-bone/30"
          >
            {busy ?? t("claim.sui.relayButton")}
          </button>
          <p className="-mt-2 text-center text-xs text-bone/35">
            {t("claim.sui.relayNote")}
          </p>
        </>
      )}

      <section className="rounded-tray bg-bone/[0.03] px-4 py-4">
        <div className="flex items-center justify-between gap-4">
          <span className="text-xs font-medium uppercase tracking-wider text-bone/40">
            {t("claim.payingWallet")}
          </span>
          {account ? (
            <span className="break-all font-mono text-xs text-signal">{account.address}</span>
          ) : (
            <button
              type="button"
              onClick={() => open(["sui"])}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-bone ring-1 ring-inset ring-bone/20 transition-colors duration-200 hover:bg-bone/5 disabled:opacity-40"
            >
              {t("claim.connectSui")}
            </button>
          )}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-bone/35">{t("claim.sui.payerNote")}</p>
      </section>

      <button
        type="button"
        onClick={claim}
        disabled={!account || Boolean(busy)}
        className={
          relayOffered
            ? "w-full rounded-tray px-4 py-3 font-medium text-bone ring-1 ring-inset ring-bone/20 transition-all duration-200 ease-haptic hover:bg-bone/5 active:scale-[0.99] disabled:cursor-not-allowed disabled:text-bone/30"
            : "w-full rounded-tray bg-bone px-4 py-3 font-semibold text-obsidian transition-all duration-200 ease-haptic hover:bg-bone/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-bone/10 disabled:text-bone/30"
        }
      >
        {relayOffered ? t("claim.sui.claimWithMine") : (busy ?? t("claim.sui.claim"))}
      </button>

      {error && (
        <Notice tone="alarm" title={t("recover.failed")}>
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-[0.75rem] leading-relaxed text-bone/60">
            {error}
          </pre>
        </Notice>
      )}
    </>
  );
}
