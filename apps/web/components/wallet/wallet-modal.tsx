"use client";

import { hasEvmRoutes } from "@xebra/sdk/core";
import { useEffect, useRef, useState } from "react";
import { env } from "../../lib/env";
import { t } from "../../lib/i18n";
import {
  type Connection,
  FAMILY_LABEL,
  type Family,
  type WalletEntry,
} from "../../lib/wallets/types";
import { VEIL_ICON, VEIL_WALLET_KEY } from "../../lib/wallets/veil";
import { cn } from "../ui/cn";

/**
 * What each kind of wallet is for. An EVM wallet was only ever a recipient and a way to claim until
 * the routes between Arc and other EVM chains existed; with those switched on it also pays, and a
 * Stellar wallet is no longer the only way to send.
 */
const EVM_SENDS = hasEvmRoutes(env.evmRoutes);

/**
 * Whether this deployment lets Solana pay is a server setting (`SOLANA_SENDS_TO`), so the modal
 * asks once, the first time it opens, and says "recipient" until it knows.
 */
let solanaPays: Promise<boolean> | null = null;
function askSolanaPays(): Promise<boolean> {
  solanaPays ??= fetch("/api/solana-source/config", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((c: { enabled?: boolean } | null) => c?.enabled === true)
    .catch(() => false);
  return solanaPays;
}

const SOLANA_PAYS_BLURB = t("walletModal.blurb.solanaPays");

const BLURB: Record<Family, string> = {
  stellar: t(EVM_SENDS ? "walletModal.blurb.stellarMany" : "walletModal.blurb.stellar"),
  solana: t("walletModal.blurb.solana"),
  evm: t(EVM_SENDS ? "walletModal.blurb.evmMany" : "walletModal.blurb.evm"),
  sui: t("walletModal.blurb.sui"),
  aptos: t("walletModal.blurb.aptos"),
};

/**
 * The one wallet picker, for every chain.
 *
 * A native <dialog> opened with showModal(): the browser supplies the focus trap, Escape to close,
 * inert background and return of focus, none of which a hand-built overlay gets right by default.
 * Tabs are only the families the caller asked for, so the admin panel can ask for "Stellar" alone
 * and the recipient field for "Solana" or "EVM" without showing what is irrelevant.
 */
export function WalletModal({
  families,
  entries,
  connections,
  pending,
  error,
  onConnect,
  onCancel,
  onDisconnect,
  onClose,
}: {
  families: readonly Family[] | null;
  entries: Record<Family, WalletEntry[]>;
  connections: Partial<Record<Family, Connection>>;
  pending: string | null;
  error: string | null;
  onConnect: (e: WalletEntry) => void;
  onCancel?: () => void;
  onDisconnect: (f: Family) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Family>("stellar");
  const [activeError, setActiveError] = useState<string | null>(null);
  const [solanaSends, setSolanaSends] = useState(false);

  useEffect(() => {
    setActiveError(error);
  }, [error]);
  useEffect(() => {
    if (!families?.includes("solana")) return;
    let live = true;
    void askSolanaPays().then((v) => {
      if (live) setSolanaSends(v);
    });
    return () => {
      live = false;
    };
  }, [families]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (families && !d.open) {
      setTab(families[0] ?? "stellar");
      setActiveError(null);
      d.showModal();
    }
    if (!families && d.open) d.close();
  }, [families]);

  const shown = families ?? [];
  const list = entries[tab];
  const conn = connections[tab];

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click is a convenience; Escape closes a modal <dialog> natively
    <dialog
      ref={ref}
      aria-label={t("walletModal.title")}
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        "m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl outline-none bg-obsidian-raised p-0 text-bone",
        "ring-1 ring-inset ring-bone/12 backdrop:bg-obsidian/70 backdrop:backdrop-blur-sm",
        "shadow-[0_40px_80px_-32px_hsl(228_40%_2%/0.95)]",
      )}
    >
      <div className="flex items-center justify-between px-5 pb-3 pt-5">
        <h2 className="text-base font-semibold tracking-tight">{t("walletModal.title")}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("walletModal.close")}
          className="grid h-8 w-8 place-items-center rounded-full text-bone/50 transition-colors hover:bg-bone/10 hover:text-bone"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>

      {shown.length > 1 ? (
        <div
          role="tablist"
          aria-label={t("walletModal.chain")}
          className="mx-5 flex gap-1 rounded-full bg-obsidian p-1"
        >
          {shown.map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={tab === f}
              onClick={() => {
                if (tab !== f) {
                  setTab(f);
                  setActiveError(null);
                }
              }}
              className={cn(
                "flex-1 rounded-full px-3 py-1.5 text-[0.8125rem] font-medium transition-colors",
                tab === f ? "bg-bone text-obsidian" : "text-bone/55 hover:text-bone",
              )}
            >
              {FAMILY_LABEL[f]}
              {connections[f] ? (
                <span
                  aria-hidden="true"
                  className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-signal align-middle"
                />
              ) : null}
            </button>
          ))}
        </div>
      ) : null}

      <div className="px-5 pb-5 pt-4">
        <p className="text-[0.8125rem] leading-relaxed text-bone/45">
          {tab === "solana" && solanaSends ? SOLANA_PAYS_BLURB : BLURB[tab]}
        </p>

        {conn ? (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-bone/[0.05] p-3 ring-1 ring-inset ring-bone/10">
            <div className="min-w-0">
              <p className="text-[0.75rem] text-bone/45">
                {t("walletModal.connectedWith", undefined, { wallet: conn.walletName })}
              </p>
              <p className="tabular truncate font-mono text-sm" title={conn.address}>
                {conn.address.slice(0, 6)}…{conn.address.slice(-6)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDisconnect(tab)}
              className="shrink-0 rounded-full px-3 py-1.5 text-[0.8125rem] text-bone/60 ring-1 ring-inset ring-bone/15 transition-colors hover:text-bone hover:ring-bone/30"
            >
              {t("walletModal.disconnect")}
            </button>
          </div>
        ) : null}

        <ul className="mt-4 space-y-2">
          {list.length === 0 ? (
            <li className="rounded-2xl p-4 text-[0.8125rem] leading-relaxed text-bone/50 ring-1 ring-inset ring-bone/10">
              {t("walletModal.noneDetected", undefined, { chain: FAMILY_LABEL[tab] })}
            </li>
          ) : (
            list.map((w) => (
              <li key={w.key}>
                {pending === w.key ? (
                  <div
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 ring-inset",
                      "ring-bone/10 bg-bone/[0.04]",
                    )}
                  >
                    {w.icon ? (
                      <img
                        src={w.icon}
                        alt=""
                        width={32}
                        height={32}
                        className="h-8 w-8 rounded-lg"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="grid h-8 w-8 place-items-center rounded-lg bg-bone/10 text-xs"
                      >
                        {w.name.slice(0, 1)}
                      </span>
                    )}
                    <span className="flex-1 text-[0.9375rem] font-medium">{w.name}</span>
                    <span className="text-[0.75rem] text-bone/45">
                      {t("walletModal.checkWallet")}
                    </span>
                    {onCancel ? (
                      <button
                        type="button"
                        onClick={onCancel}
                        className="shrink-0 rounded-full px-2.5 py-1 text-[0.75rem] font-medium text-bone/70 ring-1 ring-inset ring-bone/15 transition-colors hover:text-bone hover:ring-bone/30"
                      >
                        {t("walletModal.cancel")}
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={pending !== null}
                    onClick={() => onConnect(w)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 ring-inset transition-colors",
                      "ring-bone/10 hover:bg-bone/[0.06] hover:ring-bone/25",
                      "disabled:cursor-wait disabled:opacity-50 disabled:hover:bg-transparent",
                    )}
                  >
                    {w.icon ? (
                      <img
                        src={w.icon}
                        alt=""
                        width={32}
                        height={32}
                        className="h-8 w-8 rounded-lg"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="grid h-8 w-8 place-items-center rounded-lg bg-bone/10 text-xs"
                      >
                        {w.name.slice(0, 1)}
                      </span>
                    )}
                    <span className="flex-1 text-[0.9375rem] font-medium">{w.name}</span>
                    <span className="text-[0.75rem] text-bone/45">
                      {w.installed
                        ? connections[w.family]?.walletKey === w.key
                          ? t("walletModal.connected")
                          : w.key === VEIL_WALLET_KEY
                            ? t("walletModal.passkeyWallet")
                            : t("walletModal.detected")
                        : t("walletModal.notDetected")}
                    </span>
                  </button>
                )}
                {!w.installed && w.installUrl ? (
                  <a
                    href={w.installUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-1 block px-3 text-[0.75rem] text-bone/45 underline underline-offset-2 hover:text-bone"
                  >
                    {t("walletModal.get", undefined, { wallet: w.name })}
                  </a>
                ) : null}
              </li>
            ))
          )}
          {tab === "stellar" && !list.some((w) => w.key === VEIL_WALLET_KEY) ? (
            // Announced, not connectable: until Veil runs our mainnet bridge (NEXT_PUBLIC_VEIL_CONNECT),
            // this is a plain row and not a button.
            <li className="flex items-center gap-3 rounded-2xl p-3 ring-1 ring-inset ring-bone/[0.07]">
              <img
                src={VEIL_ICON}
                alt=""
                width={32}
                height={32}
                className="h-8 w-8 rounded-lg opacity-60"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[0.9375rem] font-medium text-bone/60">Veil</span>
                <span className="block text-[0.75rem] text-bone/45">
                  {t("walletModal.passkeyWallet")}
                </span>
              </span>
              <span className="text-[0.75rem] text-bone/45">{t("walletModal.comingSoon")}</span>
            </li>
          ) : null}
        </ul>

        {activeError ? (
          <p
            role="alert"
            className="mt-4 rounded-2xl bg-alarm/10 p-3 text-[0.8125rem] leading-relaxed text-alarm ring-1 ring-inset ring-alarm/25"
          >
            {activeError}
          </p>
        ) : null}
      </div>
    </dialog>
  );
}
