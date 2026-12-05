"use client";

import {
  type DeepLink,
  EVM_CHAINS,
  type EvmChainId,
  evmSources,
  hasDeepLink,
  isEvmChainId,
  isHyperliquidDestination,
  parseDeepLink,
} from "@xebra/sdk/core";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SuiTransfer, hasRememberedSuiTransfer } from "../../app/sui/sui-client";
import { recallSuiEvm } from "../../app/sui/sui-evm";
import { env, isCctpRailConfigured } from "../../lib/env";
import { recallHyperliquidTransfer } from "../../lib/hyperliquid/client";
import { nextPollDelay } from "../../lib/poll-backoff";
import { SiteFooter } from "../site/site-footer";
import { TopBar } from "../site/top-bar";
import { Eyebrow } from "../ui/badge";
import { GlassCard } from "../ui/glass-card";
import { Fingerprint, Spark, Vault } from "../ui/icons";
import { Notice } from "../ui/notice";
import { Reveal } from "../ui/reveal";
import { useWallets } from "../wallet/wallet-provider";
import {
  AptosBridgeForm,
  type AptosSource,
  isDestination as isAptosDestination,
  recallAptosTransfer,
} from "./aptos-bridge-form";
import { CHAIN_NAMES, type Chain } from "./chain-glyph";
import { ChainPicker, PickerLabel } from "./chain-picker";
import { EvmBridgeForm } from "./evm-bridge-form";
import { HyperliquidBridgeForm, type HyperliquidSourceConfig } from "./hyperliquid-bridge-form";
import {
  SolanaBridgeForm,
  type SolanaSourceConfig,
  recallSolanaTransfer,
} from "./solana-bridge-form";
import { StellarBridgeForm } from "./stellar-bridge-form";

/**
 * The bridge screen: the hero, the one plate that moves money, and what stands behind it.
 *
 * The plate's contents are a form per kind of source chain (`components/bridge/*-bridge-form`).
 * This file is the frame around them, which is the part that does not change with the route.
 * `app/page.tsx` renders it and passes the server-rendered sections below the plate as children.
 *
 * A link can preselect and prefill the route (`/?from=stellar&to=base&amount=25`, as the route pages use). It is read
 * from `window.location` after mounting rather than through `useSearchParams`, which would turn the
 * whole page into client-only rendering and leave crawlers an empty shell.
 */
/**
 * Where a transfer can start: Stellar, through the wrapper; Sui, Solana or Aptos, when the server
 * switches them on; or an EVM chain, straight to Circle.
 */
type SourceId = "stellar" | "sui" | "solana" | "aptos" | "hyperliquid" | EvmChainId;

/** What `/api/sui-stellar/config` says about the Sui source: absent until it answers, and when it is off. */
interface SuiSource {
  relayer: boolean;
  maxUsdc: string | null;
  /** EVM chains Sui also sends to. */
  evm: EvmChainId[];
  /** Sui also sends to Solana. */
  solana: boolean;
}

const SUI_DIGEST = /^[1-9A-HJ-NP-Za-km-z]{32,64}$/;

function recallSuiDigest(): string | null {
  try {
    if (typeof window === "undefined") return null;
    const fromUrl = new URLSearchParams(window.location.search).get("tx")?.trim() ?? "";
    if (fromUrl && SUI_DIGEST.test(fromUrl)) return fromUrl;
    const stellarDigest = window.localStorage.getItem("xebra.sui-stellar.digest");
    if (stellarDigest && SUI_DIGEST.test(stellarDigest)) return stellarDigest;
    const evm = recallSuiEvm();
    if (evm?.digest && SUI_DIGEST.test(evm.digest)) return evm.digest;
    return null;
  } catch {
    return null;
  }
}

const aptosClaimHref = (tx: string) => `/claim?tx=${encodeURIComponent(tx)}&src=9`;
const suiClaimHref = (tx: string) => `/claim?tx=${encodeURIComponent(tx)}&src=8`;
const solanaClaimHref = (tx: string) => `/claim?tx=${encodeURIComponent(tx)}&src=5`;

function FailedConfigNotice({
  chain,
  tx,
  claimHref,
}: {
  chain: string;
  tx: string;
  claimHref: string;
}) {
  return (
    <Notice tone="info" title="Your transfer is still on its way">
      <p>
        We can&rsquo;t reach Xebra right now, so the {chain} form is hidden. Your transfer was sent:{" "}
        <span className="break-all font-mono text-xs text-bone/70">{tx}</span>
      </p>
      <p className="mt-2">
        Track or finish it here:{" "}
        <a href={claimHref} className="underline underline-offset-2 hover:text-bone">
          Open the claim page
        </a>
      </p>
    </Notice>
  );
}

export function HomeClient({ children }: { children?: React.ReactNode }) {
  const { connections, stellarKit: kit, open: openWallets } = useWallets();

  // Aptos, like Sui, is switched on by a server setting and asked for after mounting. Until it
  // answers, or when it is off, the screen is exactly what it was.
  const [aptos, setAptos] = useState<AptosSource | null>(null);
  const [aptosFailed, setAptosFailed] = useState(false);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;

    const load = async () => {
      try {
        const r = await fetch("/api/aptos/config", { cache: "no-store" });
        if (!r.ok) {
          throw new Error(`HTTP ${r.status}`);
        }
        const c: {
          enabled?: boolean;
          destinations?: unknown;
          maxUsdc?: string | null;
          relayer?: boolean;
        } | null = await r.json();

        if (!live || !c?.enabled) return;
        const destinations = Array.isArray(c.destinations)
          ? c.destinations.filter(isAptosDestination)
          : [];
        if (destinations.length === 0) return;
        setAptos({ destinations, maxUsdc: c.maxUsdc ?? null, relayer: c.relayer === true });
        setAptosFailed(false);
        failures = 0;
        // A transfer this browser was following comes back on screen.
        if (recallAptosTransfer() && !parseDeepLink(window.location.search).from) {
          setFrom("aptos");
        }
      } catch {
        if (!live) return;
        if (recallAptosTransfer()) {
          setAptosFailed(true);
          if (!parseDeepLink(window.location.search).from) {
            setFrom("aptos");
          }
          failures += 1;
          if (timer) clearTimeout(timer);
          timer = setTimeout(load, nextPollDelay(failures - 1));
        }
      }
    };

    void load();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  // Stellar always; an EVM chain only once this build lets it send. With none on, there is one
  // source, no picker, and the screen is exactly the Stellar one.
  // Sui is switched on by a server setting, so it is asked for after mounting. Until it answers, or
  // when it is off, the screen is exactly what it was.
  const [sui, setSui] = useState<SuiSource | null>(null);
  const [suiFailed, setSuiFailed] = useState(false);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;

    const load = async () => {
      try {
        const r = await fetch("/api/sui-stellar/config", { cache: "no-store" });
        if (!r.ok) {
          throw new Error(`HTTP ${r.status}`);
        }
        const c: {
          enabled?: boolean;
          relayer?: boolean;
          maxUsdc?: string | null;
          evm?: unknown;
          solana?: unknown;
        } | null = await r.json();

        if (!live || !c?.enabled) return;
        setSui({
          relayer: c.relayer === true,
          maxUsdc: c.maxUsdc ?? null,
          // Only names this build knows: a newer server cannot make the page render a chain it lacks.
          evm: Array.isArray(c.evm)
            ? c.evm.filter((id): id is EvmChainId => typeof id === "string" && isEvmChainId(id))
            : [],
          solana: c.solana === true,
        });
        setSuiFailed(false);
        failures = 0;
        // A transfer this browser was following comes back on screen, as it does on /sui.
        if (hasRememberedSuiTransfer() && !parseDeepLink(window.location.search).from) {
          setFrom("sui");
        }
      } catch {
        if (!live) return;
        if (hasRememberedSuiTransfer()) {
          setSuiFailed(true);
          if (!parseDeepLink(window.location.search).from) {
            setFrom("sui");
          }
          failures += 1;
          if (timer) clearTimeout(timer);
          timer = setTimeout(load, nextPollDelay(failures - 1));
        }
      }
    };

    void load();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  // Solana is switched on by `SOLANA_SENDS_TO`, asked for the same way as Sui.
  const [solana, setSolana] = useState<SolanaSourceConfig | null>(null);
  const [solanaFailed, setSolanaFailed] = useState(false);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;

    const load = async () => {
      try {
        const r = await fetch("/api/solana-source/config", { cache: "no-store" });
        if (!r.ok) {
          throw new Error(`HTTP ${r.status}`);
        }
        const c: {
          enabled?: boolean;
          evm?: unknown;
          stellar?: boolean;
          relayer?: boolean;
          maxUsdc?: string | null;
          stellarMinUsdc?: string;
        } | null = await r.json();

        if (!live || !c?.enabled) return;
        // Only names this build knows: a newer server cannot make the page render a chain it lacks.
        const evm = Array.isArray(c.evm)
          ? c.evm.filter((id): id is EvmChainId => typeof id === "string" && isEvmChainId(id))
          : [];
        if (evm.length === 0 && c.stellar !== true) return;
        setSolana({
          evm,
          stellar: c.stellar === true,
          relayer: c.relayer === true,
          maxUsdc: c.maxUsdc ?? null,
          stellarMinUsdc: c.stellarMinUsdc ?? "1",
        });
        setSolanaFailed(false);
        failures = 0;
        // A transfer this browser was following comes back on screen.
        if (recallSolanaTransfer() && !parseDeepLink(window.location.search).from) {
          setFrom("solana");
        }
      } catch {
        if (!live) return;
        if (recallSolanaTransfer()) {
          setSolanaFailed(true);
          if (!parseDeepLink(window.location.search).from) {
            setFrom("solana");
          }
          failures += 1;
          if (timer) clearTimeout(timer);
          timer = setTimeout(load, nextPollDelay(failures - 1));
        }
      }
    };

    void load();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, []);
  // Hyperliquid, behind `NEXT_PUBLIC_HYPERLIQUID_SOURCE` (off by default) and the server's say-so:
  // the server knows whether Xebra's fee address there is set. Switched on without it, the source
  // is shown as unavailable with the reason, never as a free route.
  const [hyperliquid, setHyperliquid] = useState<HyperliquidSourceConfig | null>(null);
  useEffect(() => {
    if (!env.hyperliquidSource) return;
    let live = true;
    (async () => {
      try {
        const r = await fetch("/api/hyperliquid/config", { cache: "no-store" });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const c = (await r.json()) as {
          enabled?: boolean;
          available?: boolean;
          reason?: string;
          destinations?: unknown;
          maxUsdc?: string | null;
        } | null;
        if (!live || !c?.enabled) return;
        // Only names this build knows: a newer server cannot make the page render a chain it lacks.
        const destinations = Array.isArray(c.destinations)
          ? c.destinations.filter(
              (id): id is HyperliquidSourceConfig["destinations"][number] =>
                typeof id === "string" && isHyperliquidDestination(id),
            )
          : [];
        setHyperliquid({
          available: c.available === true && destinations.length > 0,
          reason: typeof c.reason === "string" ? c.reason : null,
          destinations,
          maxUsdc: c.maxUsdc ?? null,
        });
        if (recallHyperliquidTransfer() && !parseDeepLink(window.location.search).from) {
          setFrom("hyperliquid");
        }
      } catch {
        // Unreachable config: the source stays hidden. A withdrawal already sent is carried by
        // Hyperliquid and Circle whatever this page shows.
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  // The top bar's wallet modal: a Sui tab too once Sui is a source here.
  const connect = useCallback(
    () =>
      openWallets([
        "stellar",
        "solana",
        "evm",
        ...(sui ? (["sui"] as const) : []),
        ...(aptos ? (["aptos"] as const) : []),
      ]),
    [openWallets, sui, aptos],
  );

  const aptosTransfer = aptosFailed ? recallAptosTransfer() : null;
  const suiDigest = suiFailed ? recallSuiDigest() : null;
  const solanaTransfer = solanaFailed ? recallSolanaTransfer() : null;

  const sources = useMemo<SourceId[]>(
    () => [
      "stellar",
      ...(sui || (suiFailed && suiDigest) ? (["sui"] as const) : []),
      ...(solana || (solanaFailed && solanaTransfer) ? (["solana"] as const) : []),
      ...(aptos || (aptosFailed && aptosTransfer) ? (["aptos"] as const) : []),
      ...(hyperliquid ? (["hyperliquid"] as const) : []),
      ...evmSources(env.evmRoutes),
    ],
    [
      sui,
      suiFailed,
      suiDigest,
      solana,
      solanaFailed,
      solanaTransfer,
      aptos,
      aptosFailed,
      aptosTransfer,
      hyperliquid,
    ],
  );
  const manyRoutes = sources.length > 1;
  const [from, setFrom] = useState<SourceId>("stellar");
  // A transfer being signed, or a receipt on show, belongs to the source it started from.
  // Changing the source then would throw away the only place its hash is displayed.
  const [busy, setBusy] = useState(false);
  // What a link asked to have filled in (`packages/sdk/src/core/deep-link.ts`). Read once after mount, because the
  // server render cannot know the query. Prefill only: the person still reviews and signs.
  const [link, setLink] = useState<DeepLink | null>(null);
  // Set once the link has had its say. A source switched on by the server (Solana) joins `sources`
  // late, so this waits for it; after that, or after the person picks a source, a config that
  // answers later must not move them back.
  const linkSettled = useRef(false);
  useEffect(() => {
    if (linkSettled.current) return;
    const parsed = parseDeepLink(window.location.search);
    if (!hasDeepLink(parsed)) return;
    // The first object is kept: `sources` can be rebuilt on every render, and a new one would loop.
    setLink((current) => current ?? parsed);
    if (parsed.from && !sources.includes(parsed.from)) return;
    linkSettled.current = true;
    if (parsed.from) setFrom(parsed.from);
  }, [sources]);
  // A link speaks for the source it named (Stellar when it named none).
  const prefill = link && (link.from ?? "stellar") === from ? link : null;

  const sourcePicker = manyRoutes ? (
    <div className="mb-6">
      <PickerLabel>Send from</PickerLabel>
      <ChainPicker<Chain>
        legend="Source chain"
        name="source-chain"
        options={sources.map((id) => ({ id, name: CHAIN_NAMES[id] }))}
        value={from}
        onChange={(id) => {
          linkSettled.current = true;
          setFrom(id as SourceId);
          setLink(null);
        }}
        disabled={busy}
      />
    </div>
  ) : null;

  return (
    <>
      <TopBar
        connections={connections}
        walletReady={Boolean(kit)}
        network={env.network}
        onConnect={connect}
      />

      <main className="mx-auto w-full max-w-xl px-4 pt-16 sm:px-5 sm:pt-24">
        <Reveal as="header" className="px-1">
          <Eyebrow>
            {manyRoutes ? "Native USDC · Circle CCTP" : "Native USDC · from Stellar"}
          </Eyebrow>
          <h1 className="mt-6 text-display font-semibold text-bone [text-wrap:balance]">
            {manyRoutes ? "Burned here." : "Two chains."}
            <br />
            <span className="text-bone/45">{manyRoutes ? "Minted there." : "One signature."}</span>
          </h1>
          <p className="mt-6 max-w-[36ch] text-[0.9375rem] leading-relaxed text-bone/45">
            {manyRoutes ? (
              "Xebra is a bridge for native USDC. Circle burns it on the chain you send from and mints the same dollars on the one you send to."
            ) : (
              <>
                Circle burns your USDC on Stellar and mints the same dollars on{" "}
                {env.stellarSendsTo.length > 0
                  ? "the chain you choose"
                  : env.arcEnabled
                    ? "Solana or Arc"
                    : "Solana"}
                .
              </>
            )}{" "}
            No wrapped asset, no bridge token, and nobody holds your funds in between.
          </p>
        </Reveal>

        {from === "stellar" && !isCctpRailConfigured && (
          <Reveal delay={80} className="mt-10">
            <Notice tone="alarm" title="Bridging is not available yet">
              The bridge contract is not configured for this deployment, so no transfer can be
              started. Nothing has been sent.
            </Notice>
          </Reveal>
        )}

        <Reveal delay={140} className="mt-12">
          <GlassCard id="bridge" labelledBy="bridge-heading" className="scroll-mt-24">
            {prefill && (
              <Notice tone="info" title="Filled in from a link" className="mb-6">
                Check the amount and the recipient address before you sign. Nothing is sent until
                you approve it in your wallet.
              </Notice>
            )}
            {aptosFailed && aptosTransfer && from !== "aptos" && (
              <div className="mb-6">
                <FailedConfigNotice
                  chain="Aptos"
                  tx={aptosTransfer.tx}
                  claimHref={aptosClaimHref(aptosTransfer.tx)}
                />
              </div>
            )}
            {suiFailed && suiDigest && from !== "sui" && (
              <div className="mb-6">
                <FailedConfigNotice
                  chain="Sui"
                  tx={suiDigest}
                  claimHref={suiClaimHref(suiDigest)}
                />
              </div>
            )}
            {solanaFailed && solanaTransfer && from !== "solana" && (
              <div className="mb-6">
                <FailedConfigNotice
                  chain="Solana"
                  tx={solanaTransfer.tx}
                  claimHref={solanaClaimHref(solanaTransfer.tx)}
                />
              </div>
            )}
            {from === "stellar" ? (
              <StellarBridgeForm
                sourcePicker={sourcePicker}
                onBusyChange={setBusy}
                prefill={prefill}
              />
            ) : from === "sui" && sui ? (
              <SuiTransfer
                embedded
                maxUsdc={sui.maxUsdc}
                relayerEnabled={sui.relayer}
                evmDestinations={sui.evm}
                solana={sui.solana}
                sourcePicker={sourcePicker}
                onBusyChange={setBusy}
              />
            ) : from === "sui" ? (
              suiFailed && suiDigest ? (
                <div className="px-5 py-6 sm:px-6">
                  {sourcePicker}
                  <FailedConfigNotice
                    chain="Sui"
                    tx={suiDigest}
                    claimHref={suiClaimHref(suiDigest)}
                  />
                </div>
              ) : null
            ) : from === "solana" && solana ? (
              <SolanaBridgeForm
                config={solana}
                sourcePicker={sourcePicker}
                onBusyChange={setBusy}
                prefill={prefill}
              />
            ) : from === "solana" ? (
              solanaFailed && solanaTransfer ? (
                <div className="px-5 py-6 sm:px-6">
                  {sourcePicker}
                  <FailedConfigNotice
                    chain="Solana"
                    tx={solanaTransfer.tx}
                    claimHref={solanaClaimHref(solanaTransfer.tx)}
                  />
                </div>
              ) : null
            ) : from === "hyperliquid" ? (
              hyperliquid ? (
                <HyperliquidBridgeForm
                  config={hyperliquid}
                  sourcePicker={sourcePicker}
                  onBusyChange={setBusy}
                />
              ) : null
            ) : from === "aptos" && aptos ? (
              <AptosBridgeForm source={aptos} sourcePicker={sourcePicker} onBusyChange={setBusy} />
            ) : from === "aptos" ? (
              aptosFailed && aptosTransfer ? (
                <div className="px-5 py-6 sm:px-6">
                  {sourcePicker}
                  <FailedConfigNotice
                    chain="Aptos"
                    tx={aptosTransfer.tx}
                    claimHref={aptosClaimHref(aptosTransfer.tx)}
                  />
                </div>
              ) : null
            ) : (
              // Keyed by source: a different chain is a different transfer, and nothing typed for
              // one (least of all a receipt) should survive into another.
              <EvmBridgeForm
                key={from}
                source={EVM_CHAINS[from]}
                routes={env.evmRoutes}
                sourcePicker={sourcePicker}
                onBusyChange={setBusy}
                prefill={prefill}
              />
            )}
          </GlassCard>
        </Reveal>

        <Reveal delay={220}>
          <Assurances />
        </Reveal>

        {children}
      </main>

      <SiteFooter
        wrapperContractId={env.cctpWrapperContractId}
        {...(manyRoutes ? { contractLabel: "Stellar contract" } : {})}
      />
    </>
  );
}

/**
 * Three claims, on one hairline-separated row rather than three cards. They are supporting
 * detail; giving each its own elevated surface would put them in competition with the plate
 * that actually does the work.
 */
function Assurances() {
  const items = [
    { icon: Vault, title: "Non-custodial", body: "Funds move contract to contract." },
    { icon: Fingerprint, title: "Circle-attested", body: "Each burn carries its own proof." },
    { icon: Spark, title: "Delivered for you", body: "Circle mints it. Usually a few minutes." },
  ];

  return (
    <ul className="mt-12 grid gap-px overflow-hidden rounded-tray bg-bone/[0.06] sm:grid-cols-3">
      {items.map(({ icon: Icon, title, body }) => (
        <li key={title} className="bg-obsidian/90 px-4 py-5">
          <Icon className="h-[1.125rem] w-[1.125rem] text-bone/40" />
          <h3 className="mt-3 text-[0.8125rem] font-medium tracking-[-0.01em] text-bone/80">
            {title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-bone/35">{body}</p>
        </li>
      ))}
    </ul>
  );
}
