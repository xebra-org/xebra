"use client";

import { useState } from "react";
import { ErrorNotice } from "../../components/ui/error-notice";
import { Notice } from "../../components/ui/notice";
import { useWallets } from "../../components/wallet/wallet-provider";
import { env } from "../../lib/env";
import { reportError } from "../../lib/format-error";
import { t } from "../../lib/i18n";
import { claimOnStellar } from "../../lib/sui-stellar/claim-client";
import type { UserError } from "../../lib/user-error";
import { stellarClaimRoute } from "./claim-kind";
import { stellarFinishError } from "./stellar-claim-error";

/**
 * The Stellar half of `/claim`: finish a transfer whose Circle message is addressed to Stellar,
 * from any Stellar wallet.
 *
 * Circle's Forwarding Service does not deliver into Stellar, so Xebra's relayer normally does; when
 * it has not, this is the same finish the send forms offer (`evm-stellar-panel.tsx`): Xebra's server
 * prepares Circle's `mint_and_forward` with the person as the source account (after simulating it
 * and checking the recipient can hold USDC), their wallet signs, and `claimOnStellar` sends it and
 * waits for Stellar to confirm. They pay the network fee in XLM and nothing else; the USDC goes to
 * the account the burn named, which is read from the burn, never from this page.
 */
export function StellarClaim({ sourceDomain, tx }: { sourceDomain: number; tx: string }) {
  const { connections, stellarKit, open } = useWallets();
  const connection = connections.stellar ?? null;
  const route = stellarClaimRoute(sourceDomain, tx);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<UserError | null>(null);
  const [done, setDone] = useState<{ hash: string } | { already: true } | null>(null);

  if (!route) {
    return (
      <Notice tone="alarm" title={t("claim.stellar.noRoute.title")}>
        {t("claim.stellar.noRoute.body")}
      </Notice>
    );
  }

  async function finish() {
    if (!route) return;
    if (!connection || !stellarKit) {
      open(["stellar"]);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const r = await claimOnStellar(stellarKit, connection.address, route.tx, {
        url: route.url,
        key: route.key,
      });
      setDone(r.delivered ? { already: true } : { hash: r.hash });
    } catch (err) {
      reportError("stellar claim failed", err);
      setError(stellarFinishError(err, connection.walletName));
    } finally {
      setBusy(false);
    }
  }

  if (done && "already" in done) {
    return (
      <Notice tone="signal" title={t("claim.stellar.already.title")}>
        {t("claim.stellar.already.body")}
      </Notice>
    );
  }

  if (done) {
    const network = env.stellarNetworkPassphrase.includes("Test SDF") ? "testnet" : "public";
    return (
      <Notice tone="signal" title={t("claim.stellar.finished.title")}>
        <p>{t("claim.stellar.finished.body")}</p>
        <p className="mt-2 break-all font-mono text-[0.75rem] text-bone/60">{done.hash}</p>
        <a
          href={`https://stellar.expert/explorer/${network}/tx/${done.hash}`}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-block text-[0.8125rem] text-signal underline underline-offset-2"
        >
          {t("claim.viewStellarExpert")}
        </a>
      </Notice>
    );
  }

  return (
    <>
      <Notice tone="signal" title={t("claim.stellar.ready.title")}>
        {t("claim.stellar.ready.body")}
      </Notice>

      <section className="rounded-tray bg-bone/[0.03] px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="text-xs font-medium uppercase tracking-wider text-bone/40">
            {t("claim.payingWallet")}
          </span>
          {connection ? (
            <span className="break-all font-mono text-xs text-signal">{connection.address}</span>
          ) : (
            <button
              type="button"
              onClick={() => open(["stellar"])}
              className="inline-flex min-h-10 items-center rounded-full border border-line bg-field px-4 text-sm font-semibold transition-colors duration-400 ease-haptic hover:bg-line active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              {t("claim.connectStellar")}
            </button>
          )}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-bone/35">
          {t("claim.stellar.payerNote")}
        </p>
      </section>

      <button
        type="button"
        onClick={finish}
        disabled={busy}
        aria-busy={busy}
        className="w-full rounded-tray bg-bone px-4 py-3 font-semibold text-obsidian transition-all duration-200 ease-haptic hover:bg-bone/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-bone/10 disabled:text-bone/30"
      >
        {busy
          ? t("claim.stellar.busy")
          : connection
            ? t("claim.stellar.finish")
            : t("claim.stellar.connectToFinish")}
      </button>

      {error && <ErrorNotice error={error} />}
    </>
  );
}
