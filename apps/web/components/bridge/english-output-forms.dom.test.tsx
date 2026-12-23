import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { EVM_CHAINS } from "@xebra/sdk/core";
import { type FunctionComponent, type ReactNode, createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * What an English reader sees on the Stellar and EVM forms, pinned so that moving strings into
 * messages cannot change a word. Everything that reaches a chain, Circle or a wallet is stubbed.
 */

const m = vi.hoisted(() => ({
  connections: {} as Record<string, unknown>,
  openWallets: vi.fn(),
  getWrapperDomains: vi.fn(),
  getWrapperFeeParams: vi.fn(),
  quoteBridge: vi.fn(),
  submitBridge: vi.fn(),
  waitForTx: vi.fn(),
  getUsdcBalance: vi.fn(),
  getDelivery: vi.fn(),
  getRouteHealth: vi.fn(),
  suiRelayAvailable: vi.fn(),
  relayToSui: vi.fn(),
  resolveRecipient: vi.fn(),
  getUsdcBalance6: vi.fn(),
  submitEvmBridge: vi.fn(),
  watchBurn: vi.fn(),
  ensureChain: vi.fn(),
  sendTransaction: vi.fn(),
  waitForReceipt: vi.fn(),
  quote: vi.fn(),
  createTransfer: vi.fn(),
  readSpendingAccount: vi.fn(),
  submitBridgeWithVeil: vi.fn(),
  checkVeilMoney: vi.fn(),
  getWrapperSettings: vi.fn(),
}));

vi.mock("../../lib/env", () => ({
  isCctpRailConfigured: true,
  env: {
    network: "mainnet",
    sorobanRpcUrl: "https://rpc.test",
    horizonUrl: "https://horizon.test",
    stellarNetworkPassphrase: "Public Global Stellar Network ; September 2015",
    usdcSacAddress: "CUSDC",
    cctpTokenMessengerId: "CTOKEN",
    cctpWrapperContractId: "CWRAPPER",
    arcEnabled: true,
    stellarSendsTo: ["base"],
    stellarToSui: true,
    arcUseWrapper: false,
    feeAddresses: { evm: null },
  },
}));
vi.mock("../wallet/wallet-provider", () => ({
  useWallets: () => ({
    connections: m.connections,
    stellarKit: {},
    open: m.openWallets,
    syncEvmChain: async () => {},
  }),
}));
vi.mock("../../lib/cctp-bridge", async (original) => ({
  ...(await original<object>()),
  getWrapperDomains: m.getWrapperDomains,
  getWrapperFeeParams: m.getWrapperFeeParams,
  quoteBridge: m.quoteBridge,
  submitBridge: m.submitBridge,
  waitForTx: m.waitForTx,
  getUsdcBalance: m.getUsdcBalance,
}));
vi.mock("../../lib/circle-status", async (original) => ({
  ...(await original<object>()),
  getDelivery: m.getDelivery,
  getRouteHealth: m.getRouteHealth,
}));
vi.mock("../../lib/stellar-sui-relay", () => ({
  suiRelayAvailable: m.suiRelayAvailable,
  relayToSui: m.relayToSui,
}));
vi.mock("../../lib/solana-recipient", () => ({ resolveRecipient: m.resolveRecipient }));
vi.mock("../../lib/evm-bridge", async (original) => ({
  ...(await original<object>()),
  getUsdcBalance6: m.getUsdcBalance6,
  submitEvmBridge: m.submitEvmBridge,
  watchBurn: m.watchBurn,
}));
vi.mock("../../lib/evm-rpc", async (original) => ({
  ...(await original<object>()),
  ensureChain: m.ensureChain,
  sendTransaction: m.sendTransaction,
  waitForReceipt: m.waitForReceipt,
}));
vi.mock("../../lib/evm-wrapper", async (original) => ({
  ...(await original<object>()),
  getWrapperSettings: m.getWrapperSettings,
}));
vi.mock("../../lib/veil-spending", async (original) => ({
  ...(await original<object>()),
  readSpendingAccount: m.readSpendingAccount,
}));
vi.mock("../../lib/veil-bridge", async (original) => ({
  ...(await original<object>()),
  submitBridgeWithVeil: m.submitBridgeWithVeil,
  checkVeilMoney: m.checkVeilMoney,
}));
vi.mock("../../lib/wallets/veil", async (original) => ({
  ...(await original<object>()),
  openVeilWindow: () => ({ close() {} }),
}));
vi.mock("@xebra/sdk", async (original) => ({
  ...(await original<object>()),
  createXebraClient: () => ({ quote: m.quote, createTransfer: m.createTransfer }),
}));

import { env } from "../../lib/env";
import { VeilConnectError } from "../../lib/wallets/veil";
import { EvmBridgeForm } from "./evm-bridge-form";
import { EvmStellarPanel } from "./evm-stellar-panel";
import {
  StellarBridgeForm,
  type StellarWaitOutcome,
  mapStellarBurnResult,
} from "./stellar-bridge-form";

type Form = FunctionComponent<Record<string, unknown>>;
const Stellar = StellarBridgeForm as unknown as Form;
const Evm = EvmBridgeForm as unknown as Form;
const Panel = EvmStellarPanel as unknown as Form;

const G = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";
const EVM = "0x1111111111111111111111111111111111111111";
const SUI = `0x${"2".repeat(64)}`;
const HASH = "a".repeat(64);
const EVM_HASH = `0x${"b".repeat(64)}`;
const provider = { request: async () => null };

const stellarWallet = { walletKey: "freighter", walletName: "Freighter", address: G };
const evmWallet = (chainId: number) => ({
  walletKey: "metamask",
  walletName: "MetaMask",
  address: EVM,
  provider,
  chainId,
});

const tier = (finalityThreshold: 1000 | 2000) => ({
  finalityThreshold,
  high: 50_000,
  minimumFeePpb: finalityThreshold === 1000 ? 130_000 : 0,
});
const health = (extra: object = {}) => ({
  status: "ok",
  reasons: [],
  checkedAt: 0,
  quote: { low: 200_000, med: 200_000, high: 200_000 },
  tiers: { standard: tier(2000), fast: tier(1000) },
  slowestMs: 1,
  ...extra,
});
const domain = {
  forward: true,
  maxForwardFee: 20_000_000n,
  accountCreation: true,
  maxForwardFeeNewAccount: 40_000_000n,
};
const bridgeQuote = (extra: object = {}) => ({
  amount: 50_000_000n,
  fee: 2_500_000n,
  accountFee: 0n,
  netBurned: 49_500_000n,
  remainder: 0n,
  forwardFee: 2_000_000n,
  wrapperTake: 500_000n,
  forwarded: true,
  accountCreated: false,
  ...extra,
});
const sdkQuote = {
  amount: "5",
  recipientGets: "4.9",
  fees: { circle: "0.01", delivery: "0.02", xebra: "0.07", total: "0.1" },
};

/** What Xebra's own API answers. Horizon is out of reach, so an address is left unchecked. */
const answer = (status: number, body: object) =>
  vi.stubGlobal("fetch", async (url: unknown) => {
    if (!String(url).startsWith("/api/")) throw new Error("offline");
    return { ok: status === 200, status, json: async () => body };
  });

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  answer(500, {});
  for (const f of Object.values(m)) if (typeof f === "function") f.mockReset();
  m.connections = {};
  m.getWrapperDomains.mockResolvedValue(
    new Map([
      [5, domain],
      [6, domain],
      [26, domain],
      [8, { ...domain, forward: false }],
    ]),
  );
  m.getWrapperFeeParams.mockResolvedValue({ feeBps: 10n, minFee: 1_000_000n });
  m.quoteBridge.mockResolvedValue(bridgeQuote());
  m.getUsdcBalance.mockResolvedValue(1_000_000_000n);
  m.getUsdcBalance6.mockResolvedValue(100_000_000n);
  m.getDelivery.mockResolvedValue({ status: "known", state: "waiting" });
  m.relayToSui.mockResolvedValue({ status: "known", state: "waiting" });
  m.getRouteHealth.mockResolvedValue(health());
  m.suiRelayAvailable.mockResolvedValue(true);
  m.waitForTx.mockResolvedValue(undefined);
  m.submitBridge.mockResolvedValue({ txHash: HASH });
  m.submitEvmBridge.mockResolvedValue({ txHash: EVM_HASH });
  m.watchBurn.mockResolvedValue("success");
  m.waitForReceipt.mockResolvedValue("success");
  m.sendTransaction.mockResolvedValue(EVM_HASH);
  m.quote.mockResolvedValue(sdkQuote);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Each run of visible text, then accessible names, placeholders and tooltips. */
function words(root: HTMLElement): string[] {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.normalize();
  const out: string[] = [];
  const walk = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push(n.textContent ?? "");
  for (const el of copy.querySelectorAll("[aria-label], [placeholder], [title]")) {
    for (const a of ["aria-label", "placeholder", "title"]) {
      const value = el.getAttribute(a);
      if (value) out.push(`${a}: ${value}`);
    }
  }
  return out;
}
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** In steps, because one answer (Circle's fee) starts the next question (the price). */
async function wait(ms = 3_000) {
  for (let i = 0; i < 5; i++) await pass(500);
  await pass(Math.max(0, ms - 2_500));
}
async function show(node: ReactNode) {
  const { container } = render(node as never);
  await wait();
  return container;
}
async function press(root: ParentNode, text: string | RegExp) {
  const found = [...root.querySelectorAll("button")].find((b) =>
    typeof text === "string" ? b.textContent === text : text.test(b.textContent ?? ""),
  );
  if (!found) throw new Error(`No button ${text}: ${root.textContent}`);
  await act(async () => {
    fireEvent.click(found);
    await vi.advanceTimersByTimeAsync(100);
  });
}
async function type(root: ParentNode, id: string, value: string) {
  fireEvent.change(root.querySelector(`#${id}`) as HTMLInputElement, { target: { value } });
  await wait();
}

describe("English output of the Stellar form", () => {
  const toBase = { to: "base", amount: "5", recipient: EVM } as never;
  const connect = () => {
    m.connections = { stellar: stellarWallet };
  };
  async function review(props: object = {}) {
    connect();
    const root = await show(h(Stellar, { prefill: toBase, ...props }));
    await press(root, "Continue");
    return root;
  }

  it("burn outcomes", () => {
    const outcomes: StellarWaitOutcome[] = ["failed", "expired", "unconfirmed", "timeout"];
    expect(outcomes.map((o) => mapStellarBurnResult(o, HASH))).toMatchSnapshot();
  });

  it("no wallet, then ready to send", async () => {
    expect(words(await show(h(Stellar, {})))).toMatchSnapshot();
    cleanup();
    connect();
    expect(words(await show(h(Stellar, { prefill: toBase })))).toMatchSnapshot();
  });

  it("amounts it cannot send", async () => {
    connect();
    const root = await show(h(Stellar, { prefill: toBase }));
    for (const amount of ["0", "0.5"]) {
      await type(root, "amount", amount);
      expect(words(root)).toMatchSnapshot();
    }
  });

  it("settings unread, chain not committed, no fee, Circle down or slow", async () => {
    connect();
    m.getWrapperDomains.mockResolvedValue(null);
    expect(words(await show(h(Stellar, {})))).toMatchSnapshot();
    cleanup();
    m.getWrapperDomains.mockResolvedValue(new Map());
    expect(words(await show(h(Stellar, {})))).toMatchSnapshot();
    cleanup();
    m.getWrapperDomains.mockResolvedValue(new Map([[6, domain]]));
    for (const value of [
      null,
      health({ status: "down", reasons: ["Reason one."] }),
      health({ status: "degraded", reasons: ["Circle is slow"] }),
    ]) {
      m.getRouteHealth.mockResolvedValue(value);
      const root = await show(h(Stellar, { prefill: toBase }));
      expect(words(root)).toMatchSnapshot();
      cleanup();
    }
  });

  it("review: ready, not enough, no price, wrong path", async () => {
    m.quoteBridge.mockResolvedValue(bridgeQuote({ remainder: 5n }));
    expect(words(await review())).toMatchSnapshot();
    cleanup();
    m.getUsdcBalance.mockResolvedValue(10_000_000n);
    connect();
    expect(words(await show(h(Stellar, { prefill: toBase })))).toMatchSnapshot();
    cleanup();
    m.getUsdcBalance.mockResolvedValue(1_000_000_000n);
    const root = await review();
    m.quoteBridge.mockResolvedValue(bridgeQuote({ forwarded: false }));
    m.getRouteHealth.mockResolvedValue(
      health({ quote: { low: 210_000, med: 210_000, high: 210_000 } }),
    );
    await wait(61_000);
    expect(words(root)).toMatchSnapshot();
  });

  it("to Sui: review, wrong path and both receipts", async () => {
    connect();
    const prefill = { to: "sui", amount: "5", recipient: SUI } as never;
    expect(words(await show(h(Stellar, { prefill })))).toMatchSnapshot();
    cleanup();
    m.quoteBridge.mockResolvedValue(bridgeQuote({ forwarded: false }));
    for (const relayed of [true, false]) {
      localStorage.clear();
      m.suiRelayAvailable.mockResolvedValue(relayed);
      const root = await show(h(Stellar, { prefill }));
      await press(root, "Continue");
      if (relayed) expect(words(root)).toMatchSnapshot();
      await press(root, /^Pay /);
      expect(words(root)).toMatchSnapshot();
      cleanup();
    }
  });

  it("checks right before sending say why nothing was sent", async () => {
    const stops: Array<() => void> = [
      () => m.getWrapperDomains.mockRejectedValue(new Error("x")),
      () => m.getWrapperDomains.mockResolvedValue(new Map()),
      () =>
        m.getRouteHealth.mockResolvedValue(health({ status: "down", reasons: ["Reason one."] })),
      () => m.getRouteHealth.mockResolvedValue(null),
      () => m.quoteBridge.mockResolvedValue(bridgeQuote({ forwarded: false })),
      () => m.quoteBridge.mockResolvedValue(bridgeQuote({ fee: 2_600_000n })),
    ];
    for (const stop of stops) {
      const root = await review();
      stop();
      await press(root, /^Pay /);
      expect(words(root)).toMatchSnapshot();
      cleanup();
      m.getWrapperDomains.mockReset().mockResolvedValue(new Map([[6, domain]]));
      m.getRouteHealth.mockReset().mockResolvedValue(health());
      m.quoteBridge.mockReset().mockResolvedValue(bridgeQuote());
    }
  });

  it("paying: the wallet prompt, then Stellar confirming, then refusals", async () => {
    const { BridgeSubmitError } = await import("../../lib/cctp-bridge");
    m.submitBridge.mockReturnValue(new Promise(() => {}));
    let root = await review();
    await press(root, /^Pay /);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    m.submitBridge.mockResolvedValue({ txHash: HASH });
    m.waitForTx.mockReturnValue(new Promise(() => {}));
    root = await review();
    await press(root, /^Pay /);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    for (const message of ["The bridge is paused.", "HostError: Error(Contract, #1)"]) {
      localStorage.clear();
      m.submitBridge.mockRejectedValue(new BridgeSubmitError(message));
      root = await review();
      await press(root, /^Pay /);
      expect(words(root)).toMatchSnapshot();
      cleanup();
    }
  });

  it("burn: waiting, refused, not sent, unconfirmed", async () => {
    const { StellarTxNotFoundError } = await import("../../lib/cctp-bridge");
    m.waitForTx.mockRejectedValue(new Error("Timed out"));
    const root = await review();
    await press(root, /^Pay /);
    expect(words(root)).toMatchSnapshot();
    await wait(60_000);
    expect(words(root)).toMatchSnapshot();
    await press(root, "Start over");
    expect(words(root)).toMatchSnapshot();
    cleanup();
    localStorage.clear();
    m.waitForTx.mockRejectedValue(new Error("x was included in a ledger but failed."));
    const failed = await review();
    await press(failed, /^Pay /);
    expect(words(failed)).toMatchSnapshot();
    cleanup();
    localStorage.clear();
    m.submitBridge.mockResolvedValue({ txHash: HASH, maxTimeMs: Date.now() - 60_000 });
    m.waitForTx.mockRejectedValue(new StellarTxNotFoundError("404", HASH, Date.now() + 3_600_000));
    const expired = await review();
    await press(expired, /^Pay /);
    await wait(10_000);
    expect(words(expired)).toMatchSnapshot();
  });

  it("on the way, unreachable, stalled, unsaved, delivered", async () => {
    const sent = async () => {
      localStorage.clear();
      const root = await review();
      await press(root, /^Pay /);
      return root;
    };
    let root = await sent();
    expect(words(root)).toMatchSnapshot();
    await wait(31 * 60_000);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    m.getDelivery.mockResolvedValue({ status: "known", state: "forwarding" });
    root = await sent();
    expect(words(root)).toMatchSnapshot();
    await wait(31 * 60_000);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    m.getDelivery.mockResolvedValue({ status: "unknown", reason: "x" });
    root = await sent();
    await wait(30_000);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    m.getDelivery.mockResolvedValue({ status: "known", state: "waiting" });
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    root = await sent();
    expect(words(root)).toMatchSnapshot();
    set.mockRestore();
    cleanup();
    m.getDelivery.mockResolvedValue({ status: "known", state: "delivered" });
    root = await sent();
    expect(words(root)).toMatchSnapshot();
  });

  const connectVeil = () => {
    m.connections = { stellar: { walletKey: "stellar:veil", walletName: "Veil", address: G } };
  };

  it("Veil: sending, watching the balance, checks that stop it, idle", async () => {
    connectVeil();
    m.submitBridgeWithVeil.mockReturnValueOnce(new Promise(() => {}));
    let root = await show(h(Stellar, { prefill: toBase }));
    await press(root, "Continue");
    await press(root, /^Pay /);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    m.submitBridgeWithVeil.mockRejectedValue(new VeilConnectError("cancelled", "closed"));
    m.checkVeilMoney.mockReturnValue(new Promise(() => {}));
    root = await show(h(Stellar, { prefill: toBase }));
    await press(root, "Continue");
    await press(root, /^Pay /);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    const price = bridgeQuote();
    for (const latest of [bridgeQuote({ fee: 2_600_000n }), bridgeQuote({ forwarded: false })]) {
      m.quoteBridge.mockReset().mockResolvedValueOnce(price).mockResolvedValue(latest);
      root = await show(h(Stellar, { prefill: toBase }));
      await press(root, "Continue");
      expect(words(root)).toMatchSnapshot();
      cleanup();
    }
    m.quoteBridge.mockReset().mockResolvedValue(price);
    root = await show(h(Stellar, { prefill: toBase }));
    await press(root, "Continue");
    await wait(5 * 60_000);
    expect(words(root)).toMatchSnapshot();
  });

  it("Veil: the spending account", async () => {
    connectVeil();
    m.readSpendingAccount.mockResolvedValue({
      exists: true,
      usdc: 10_000_000n,
      xlmFree: 10n ** 8n,
    });
    let root = await show(h(Stellar, { prefill: toBase }));
    const choose = async () => {
      await act(
        async () => void fireEvent.click(root.querySelector("input[value=spending]") as Element),
      );
      await wait();
    };
    await choose();
    expect(words(root)).toMatchSnapshot();
    await type(root, "veil-spending", `S${"A".repeat(55)}`);
    expect(words(root)).toMatchSnapshot();
    m.getUsdcBalance.mockResolvedValue(10_000_000n);
    await type(root, "veil-spending", G);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    localStorage.clear();
    m.getUsdcBalance.mockResolvedValue(1_000_000_000n);
    m.readSpendingAccount
      .mockResolvedValueOnce({ exists: true, usdc: 10n ** 9n, xlmFree: 10n ** 8n })
      .mockResolvedValue({ exists: true, usdc: 10n ** 9n, xlmFree: 0n });
    root = await show(h(Stellar, { prefill: toBase }));
    await choose();
    await type(root, "veil-spending", G);
    expect(words(root)).toMatchSnapshot();
  });
});

describe("English output of the EVM form", () => {
  const routes = {
    arcSendsTo: ["base", "solana"],
    arcReceivesFrom: ["base"],
    evmToSolana: ["base"],
    evmToStellar: ["base"],
    evmToSui: ["base"],
  } as never;
  const base = EVM_CHAINS.base;
  const arc = EVM_CHAINS.arc;
  const toArc = { to: "arc", amount: "5", recipient: EVM } as never;
  const connect = (chain = base) => {
    m.connections = { evm: evmWallet(chain.chainId) };
  };
  const form = (extra: object = {}) =>
    show(h(Evm, { source: base, routes, prefill: toArc, ...extra }));
  async function review() {
    connect();
    const root = await form();
    await press(root, "Continue");
    return root;
  }

  it("no wallet, wrong network, switching, ready", async () => {
    const empty = await form({ prefill: null });
    expect(words(empty)).toMatchSnapshot();
    await type(empty, "amount", "");
    expect(words(empty)).toMatchSnapshot();
    cleanup();
    m.connections = { evm: evmWallet(1) };
    m.ensureChain.mockReturnValue(new Promise(() => {}));
    const root = await form();
    expect(words(root)).toMatchSnapshot();
    await press(root, /^Switch wallet to/);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    connect();
    expect(words(await form())).toMatchSnapshot();
  });

  it("from Arc, to Solana, zero, not enough", async () => {
    connect(arc);
    const root = await form({ source: arc, prefill: { to: "base", recipient: EVM } });
    expect(words(root)).toMatchSnapshot();
    await type(root, "amount", "0");
    expect(words(root)).toMatchSnapshot();
    await type(root, "amount", "500");
    expect(words(root)).toMatchSnapshot();
    cleanup();
    connect();
    const other = await form({ prefill: { to: "solana" } });
    expect(words(other)).toMatchSnapshot();
    await type(other, "amount", "500");
    expect(words(other)).toMatchSnapshot();
  });

  it("no fee, Circle down or slow", async () => {
    connect();
    for (const value of [
      null,
      health({ status: "down", reasons: ["Reason one."] }),
      health({ status: "degraded", reasons: ["Circle is slow"] }),
      health({ tiers: { standard: tier(2000), fast: null } }),
    ]) {
      m.getRouteHealth.mockResolvedValue(value);
      expect(words(await form())).toMatchSnapshot();
      cleanup();
    }
  });

  it("Xebra's own contract on Arc cannot be read", async () => {
    connect(arc);
    Object.assign(env, { arcUseWrapper: true });
    m.getWrapperSettings.mockResolvedValue(null);
    expect(
      words(await form({ source: arc, prefill: { to: "base", recipient: EVM } })),
    ).toMatchSnapshot();
    Object.assign(env, { arcUseWrapper: false });
  });

  it("review, and what stops a send", async () => {
    let root = await review();
    expect(words(root)).toMatchSnapshot();
    m.submitEvmBridge.mockReturnValue(new Promise(() => {}));
    await press(root, /^Pay /);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    const dearer = { ...tier(1000), high: 60_000 };
    for (const value of [
      null,
      health({ status: "down", reasons: ["Reason one."] }),
      health({ tiers: { standard: tier(2000), fast: null } }),
      health({ tiers: { standard: tier(2000), fast: dearer } }),
    ]) {
      m.getRouteHealth.mockResolvedValue(health());
      root = await review();
      m.getRouteHealth.mockResolvedValue(value);
      await press(root, /^Pay /);
      expect(words(root)).toMatchSnapshot();
      cleanup();
    }
  });

  it("the fee cannot be read again after the approval", async () => {
    m.submitEvmBridge.mockImplementation(async (req: { currentMaxFee(): Promise<bigint> }) => {
      m.getRouteHealth.mockResolvedValue(null);
      await req.currentMaxFee();
    });
    const root = await review();
    await press(root, /^Pay /);
    expect(words(root)).toMatchSnapshot();
  });

  it("receipts: every state of a sent transfer", async () => {
    const sent = async () => {
      const root = await review();
      await press(root, /^Pay /);
      return root;
    };
    for (const state of ["waiting", "forwarding", "failed", "delivered"]) {
      m.getDelivery.mockResolvedValue({
        status: "known",
        state,
        ...(state === "delivered" ? { forwardTxHash: EVM_HASH } : {}),
      });
      const root = await sent();
      expect(words(root)).toMatchSnapshot();
      if (state === "waiting" || state === "forwarding") {
        await wait(31 * 60_000);
        expect(words(root)).toMatchSnapshot();
      }
      cleanup();
    }
    m.getDelivery.mockResolvedValue({ status: "known", state: "claimable" });
    let root = await sent();
    await wait(11 * 60_000);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    m.getDelivery.mockResolvedValue({ status: "unknown", reason: "x" });
    root = await sent();
    await wait(30_000);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    m.watchBurn.mockResolvedValue("reverted");
    root = await sent();
    expect(words(root)).toMatchSnapshot();
  });

  it("a standard transfer's receipt, and the panel's heading", async () => {
    m.getRouteHealth.mockResolvedValue(health({ tiers: { standard: tier(2000), fast: null } }));
    const root = await review();
    await press(root, /^Pay /);
    expect(words(root)).toMatchSnapshot();
    cleanup();
    for (const to of ["stellar", "sui"]) {
      expect(words(await form({ prefill: { to } }))).toMatchSnapshot();
      cleanup();
    }
  });
});

describe("English output of the EVM to Stellar panel", () => {
  const base = EVM_CHAINS.base;
  const claimed = EVM_CHAINS.injective;
  const targets: Array<[string, object, string]> = [
    ["Stellar", {}, G],
    ["Sui", { toSui: true }, SUI],
    ["a chain they claim on", { to: claimed }, EVM],
  ];
  const connect = () => {
    m.connections = { evm: evmWallet(base.chainId) };
  };
  const step = (id: string) => ({
    id,
    tx: { kind: "evm", to: EVM, data: "0x", chainId: base.chainId },
  });

  describe.each(targets)("to %s", (_name, props, recipient) => {
    const panel = (extra: object = {}) =>
      show(h(Panel, { source: base, initialRecipient: recipient, ...props, ...extra }));

    it("form and review", async () => {
      expect(words(await panel({ initialRecipient: "" }))).toMatchSnapshot();
      cleanup();
      expect(words(await panel({ initialRecipient: "nope" }))).toMatchSnapshot();
      cleanup();
      connect();
      const root = await panel();
      expect(words(root)).toMatchSnapshot();
      await press(root, "Continue");
      expect(words(root)).toMatchSnapshot();
    });

    it("sent, and finished or stuck", async () => {
      connect();
      m.createTransfer.mockResolvedValue({ steps: [step("approve"), step("burn"), step("fee")] });
      const answers = [
        [200, { status: "pending" }],
        [200, { status: "submitted" }],
        [200, { status: "submitted", hash: HASH }],
        [200, { status: "failed" }],
        [404, {}],
      ] as const;
      for (const [status, body] of answers) {
        answer(status, body);
        const root = await panel();
        await press(root, "Continue");
        await press(root, /^Pay /);
        expect(words(root)).toMatchSnapshot();
        cleanup();
      }
    });
  });

  it("a .sui name, and a connected Stellar wallet that can finish it", async () => {
    connect();
    answer(200, { status: "found", address: SUI });
    const named = { source: base, toSui: true, initialRecipient: "alice.sui" };
    expect(words(await show(h(Panel, named)))).toMatchSnapshot();
    cleanup();
    m.connections = { ...m.connections, stellar: stellarWallet };
    m.createTransfer.mockResolvedValue({ steps: [step("burn")] });
    answer(200, { status: "failed" });
    const root = await show(h(Panel, { source: base, initialRecipient: G }));
    await press(root, "Continue");
    await press(root, /^Pay /);
    expect(words(root)).toMatchSnapshot();
  });

  it("amounts it cannot send, and no price", async () => {
    connect();
    const root = await show(h(Panel, { source: base }));
    for (const amount of ["0", "500"]) {
      await type(root, "evm-stellar-amount", amount);
      expect(words(root)).toMatchSnapshot();
    }
    cleanup();
    m.getUsdcBalance6.mockResolvedValue(0n);
    expect(words(await show(h(Panel, { source: base })))).toMatchSnapshot();
    cleanup();
    m.getUsdcBalance6.mockResolvedValue(100_000_000n);
    m.quote.mockRejectedValue(new Error("No price."));
    expect(words(await show(h(Panel, { source: base })))).toMatchSnapshot();
  });

  it("each step in the wallet, and what goes wrong", async () => {
    connect();
    const run = async () => {
      const root = await show(h(Panel, { source: base, initialRecipient: G }));
      await press(root, "Continue");
      await press(root, /^Pay /);
      expect(words(root)).toMatchSnapshot();
      cleanup();
    };
    const never = new Promise<never>(() => {});
    m.ensureChain.mockReturnValueOnce(never);
    await run();
    m.createTransfer.mockReturnValueOnce(never);
    await run();
    m.createTransfer.mockResolvedValue({ steps: [step("approve"), step("burn"), step("fee")] });
    m.sendTransaction.mockReturnValueOnce(never);
    await run();
    m.waitForReceipt.mockReturnValueOnce(never);
    await run();
    m.waitForReceipt.mockResolvedValueOnce("reverted");
    await run();
    m.sendTransaction.mockResolvedValueOnce(EVM_HASH).mockReturnValueOnce(never);
    await run();
    m.sendTransaction.mockRejectedValueOnce(new Error("User rejected the request."));
    await run();
    m.sendTransaction
      .mockResolvedValueOnce(EVM_HASH)
      .mockResolvedValueOnce(EVM_HASH)
      .mockReturnValueOnce(never);
    await run();
    m.createTransfer.mockResolvedValue({ steps: [{ id: "burn", tx: { kind: "solana" } }] });
    await run();
  });
});
