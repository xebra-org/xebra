import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { type FunctionComponent, type ReactNode, createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * What an English reader sees on the Solana, Aptos, Hyperliquid and Sui forms, pinned so that moving
 * strings into messages cannot change a word. Everything that reaches a chain, Circle or a wallet is
 * stubbed.
 */

const m = vi.hoisted(() => ({
  wallets: {} as Record<string, unknown>,
  balance: null as bigint | null,
  getDelivery: vi.fn(),
  getRouteHealth: vi.fn(),
  resolveRecipient: vi.fn(),
  waitForSignature: vi.fn(),
  claimOnStellar: vi.fn(),
  signAndExecuteSui: vi.fn(),
  lastSuiBurn: vi.fn(),
  findBurnAfterFailure: vi.fn(),
  findAptosWallet: vi.fn(),
  aptosWalletOnMainnet: vi.fn(),
  currentAptosAccount: vi.fn(),
  readAptosSequenceNumber: vi.fn(),
  signAndSubmitAptos: vi.fn(),
  signAndSubmitAptosCall: vi.fn(),
  readHyperliquidBalances: vi.fn(),
  submitSigned: vi.fn(),
  burnArgs: vi.fn(),
}));

vi.mock("../../lib/env", () => ({ isCctpRailConfigured: true, env: { network: "mainnet" } }));
vi.mock("../wallet/wallet-provider", () => ({
  useWallets: () => ({
    connections: {},
    stellarKit: {},
    sui: null,
    open: () => {},
    disconnect: async () => {},
    sendSolana: async () => SIG,
    syncEvmChain: async () => {},
    ...m.wallets,
  }),
}));
vi.mock("../../lib/use-usdc-balance", () => ({ useUsdcBalance: () => m.balance }));
vi.mock("../../lib/circle-status", async (original) => ({
  ...(await original<object>()),
  getDelivery: m.getDelivery,
  getRouteHealth: m.getRouteHealth,
}));
vi.mock("../../lib/solana-recipient", () => ({ resolveRecipient: m.resolveRecipient }));
vi.mock("../../lib/solana-confirm", () => ({ waitForSignature: m.waitForSignature }));
vi.mock("../../lib/sui-stellar/claim-client", async (original) => ({
  ...(await original<object>()),
  claimOnStellar: m.claimOnStellar,
}));
vi.mock("../../lib/wallets/sui", async (original) => ({
  ...(await original<object>()),
  signAndExecuteSui: m.signAndExecuteSui,
}));
vi.mock("../../lib/sui-send-check", async (original) => ({
  ...(await original<object>()),
  lastSuiBurn: m.lastSuiBurn,
  findBurnAfterFailure: m.findBurnAfterFailure,
}));
vi.mock("../../lib/wallets/aptos", async (original) => ({
  ...(await original<object>()),
  findAptosWallet: m.findAptosWallet,
  aptosWalletOnMainnet: m.aptosWalletOnMainnet,
  currentAptosAccount: m.currentAptosAccount,
  readAptosSequenceNumber: m.readAptosSequenceNumber,
  signAndSubmitAptos: m.signAndSubmitAptos,
  signAndSubmitAptosCall: m.signAndSubmitAptosCall,
}));
vi.mock("../../lib/hyperliquid/client", async (original) => ({
  ...(await original<object>()),
  readHyperliquidBalances: m.readHyperliquidBalances,
  submitSigned: m.submitSigned,
}));
vi.mock("@xebra/sdk/build", async (original) => ({
  ...(await original<object>()),
  aptosBurnArgsFromJson: m.burnArgs,
  hyperliquidExchangeBody: () => ({}),
}));

import { Progress, SuiClient, SuiTransfer } from "../../app/sui/sui-client";
import { ForwardedProgress, SuiForwarded, feeRows } from "../../app/sui/sui-evm";
import { AptosBridgeForm, afterWalletError, nextDelivery } from "./aptos-bridge-form";
import { HyperliquidBridgeForm } from "./hyperliquid-bridge-form";
import { SolanaBridgeForm, nextStellarDelivery } from "./solana-bridge-form";

type Any = FunctionComponent<Record<string, unknown>>;
const as = (c: unknown) => c as Any;

const G = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";
const EVM = "0x1111111111111111111111111111111111111111";
const SOL = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const SIG = "5".repeat(88);
const APT = `0x${"a".repeat(64)}`;
const DIGEST = "D".repeat(44);
const HASH = "a".repeat(64);
const EVM_HASH = `0x${"b".repeat(64)}`;

const tier = { finalityThreshold: 2000, high: 50_000, minimumFeePpb: 0 };
const health = (extra: object = {}) => ({
  status: "ok",
  reasons: [],
  checkedAt: 0,
  quote: { low: 200_000, med: 200_000, high: 200_000 },
  tiers: { standard: tier, fast: null },
  slowestMs: 1,
  ...extra,
});
const down = () => health({ status: "down", reasons: ["Reason one."] });

type Answer = [number, object];
let routes: Record<string, Answer> = {};
const online = () =>
  vi.stubGlobal("fetch", async (url: unknown) => {
    const path = String(url);
    const hit = Object.entries(routes).find(([prefix]) => path.startsWith(prefix))?.[1];
    if (!hit) throw new Error("offline");
    return { ok: hit[0] < 300, status: hit[0], json: async () => hit[1] };
  });
const serve = (next: Record<string, Answer>) => {
  routes = next;
  online();
};

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  routes = {};
  online();
  for (const f of Object.values(m)) if (typeof f === "function") f.mockReset();
  m.wallets = {};
  m.balance = null;
  m.getRouteHealth.mockResolvedValue(health());
  m.getDelivery.mockResolvedValue({ status: "known", state: "waiting" });
  m.resolveRecipient.mockResolvedValue({ status: "exists", ata: SOL });
  m.waitForSignature.mockResolvedValue(undefined);
  m.signAndExecuteSui.mockResolvedValue(DIGEST);
  m.lastSuiBurn.mockResolvedValue(null);
  m.findBurnAfterFailure.mockResolvedValue({ kind: "none" });
  m.findAptosWallet.mockReturnValue({ name: "Petra" });
  m.aptosWalletOnMainnet.mockResolvedValue(true);
  m.currentAptosAccount.mockResolvedValue(APT);
  m.signAndSubmitAptos.mockResolvedValue(APT);
  m.signAndSubmitAptosCall.mockResolvedValue(APT);
  m.readHyperliquidBalances.mockResolvedValue({ perps: 40_000_000n, spot: 10_000_000n });
  m.submitSigned.mockResolvedValue({ ok: true });
  m.burnArgs.mockReturnValue({});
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
const see = (root: HTMLElement) => expect(words(root)).toMatchSnapshot();

async function fill(root: ParentNode, id: string, amount: string, recipient: string) {
  await type(root, `${id}-amount`, amount);
  await type(root, `${id}-recipient`, recipient);
}

const solanaWallet = { walletKey: "phantom", walletName: "Phantom", address: SOL };
const aptosWallet = { walletKey: "petra", walletName: "Petra", address: APT };
const suiSigner = { wallet: { name: "Slush" }, account: { address: APT } };

describe("English output of the Solana form", () => {
  const config = {
    evm: ["base", "arc"],
    stellar: true,
    relayer: true,
    maxUsdc: "100",
    stellarMinUsdc: "1",
  };
  const form = (extra: object = {}) => show(h(as(SolanaBridgeForm), { config, ...extra }));
  const connect = () => {
    m.wallets = { connections: { solana: solanaWallet } };
  };
  const built = () => serve({ "/api/solana-source/build": [200, { transaction: "tx" }] });

  it("form, errors and review", async () => {
    see(await form({ to: undefined }));
    cleanup();
    connect();
    m.balance = 20_000_000n;
    let root = await form();
    see(root);
    for (const amount of ["x", "30", "0.1"]) {
      await type(root, "solana-amount", amount);
      see(root);
    }
    await type(root, "solana-recipient", "nope");
    see(root);
    m.balance = 0n;
    await type(root, "solana-amount", "5");
    see(root);
    cleanup();
    m.balance = 1_000_000_000n;
    root = await form();
    await type(root, "solana-amount", "500");
    see(root);
    await fill(root, "solana", "5", G);
    see(root);
    await press(root, "Continue");
    see(root);
    cleanup();
    for (const relayer of [true, false]) {
      root = await form({ config: { ...config, relayer, stellar: true, evm: [] } });
      await fill(root, "solana", "5", G);
      await press(root, "Continue");
      see(root);
      cleanup();
    }
    root = await form({ config: { ...config, stellar: false } });
    await type(root, "solana-recipient", "nope");
    see(root);
    await fill(root, "solana", "5", EVM);
    await press(root, "Continue");
    see(root);
    cleanup();
    for (const value of [down(), health({ status: "down" })]) {
      m.getRouteHealth.mockResolvedValue(value);
      root = await form({ config: { ...config, stellar: false } });
      await fill(root, "solana", "5", EVM);
      see(root);
      cleanup();
    }
  });

  it("sending, and what stops it", async () => {
    connect();
    serve({ "/api/solana-source/build": [500, {}] });
    let root = await form();
    await fill(root, "solana", "5", G);
    await press(root, "Continue");
    await press(root, /^Pay /);
    see(root);
    cleanup();
    for (const hang of ["sign", "confirm"]) {
      built();
      localStorage.clear();
      m.waitForSignature.mockReturnValue(new Promise(() => {}));
      if (hang === "sign") {
        m.wallets = {
          connections: { solana: solanaWallet },
          sendSolana: () => new Promise(() => {}),
        };
      } else connect();
      root = await form();
      await fill(root, "solana", "5", G);
      await press(root, "Continue");
      await press(root, /^Pay /);
      see(root);
      cleanup();
    }
    connect();
    localStorage.clear();
    serve({});
    root = await form();
    await fill(root, "solana", "5", G);
    await press(root, "Continue");
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    await press(root, /^Pay /);
    see(root);
  });

  it("to Stellar: on the way, unreachable, refused, delivered", async () => {
    connect();
    const send = async (status: Answer | undefined) => {
      localStorage.clear();
      serve({
        "/api/solana-source/build": [200, { transaction: "tx" }],
        ...(status ? { "/api/solana-source/status": status } : {}),
      });
      const root = await form();
      await fill(root, "solana", "5", G);
      await press(root, "Continue");
      await press(root, /^Pay /);
      await wait(600_000);
      return root;
    };
    for (const status of [
      [200, { state: "pending" }],
      undefined,
      [200, { state: "complete", refusal: "bad message" }],
      [200, { state: "complete", delivered: true, recipient: G }],
    ] as Array<Answer | undefined>) {
      see(await send(status));
      cleanup();
    }
    expect([
      nextStellarDelivery({ kind: "idle" }, { status: "failed" }),
      nextStellarDelivery({ kind: "idle" }, { status: "refused", reason: "why" }),
    ]).toMatchSnapshot();
  });

  it("to an EVM chain: the receipt", async () => {
    connect();
    built();
    const root = await form({ config: { ...config, stellar: false } });
    await fill(root, "solana", "5", EVM);
    await press(root, "Continue");
    await press(root, /^Pay /);
    see(root);
  });
});

describe("English output of the Aptos form", () => {
  const source = { destinations: ["base", "solana", "stellar"], maxUsdc: "100", relayer: true };
  const form = (extra: object = {}) => show(h(as(AptosBridgeForm), { source, ...extra }));
  const connect = () => {
    m.wallets = { connections: { aptos: aptosWallet } };
  };
  const envelope = {
    sequenceNumber: "5",
    maxGasAmount: "1",
    gasUnitPrice: "1",
    expirationTimestampSecs: "1",
  };
  const build: Answer = [200, { transaction: { arguments: [] }, envelope }];
  const toBase = async () => {
    const root = await form({ to: "base" });
    await fill(root, "aptos", "5", EVM);
    await press(root, "Continue");
    return root;
  };

  it("form, errors and review", async () => {
    see(await form());
    cleanup();
    connect();
    m.balance = 20_000_000n;
    let root = await form();
    see(root);
    for (const amount of ["x", "30"]) {
      await type(root, "aptos-amount", amount);
      see(root);
    }
    m.balance = 0n;
    await type(root, "aptos-amount", "5");
    see(root);
    cleanup();
    m.balance = 1_000_000_000n;
    root = await form();
    await type(root, "aptos-amount", "500");
    see(root);
    await type(root, "aptos-recipient", "nope");
    see(root);
    cleanup();
    see(await toBase());
    cleanup();
    root = await form({ to: "solana" });
    see(root);
    await fill(root, "aptos", "5", SOL);
    await press(root, "Continue");
    see(root);
    cleanup();
    for (const relayer of [true, false]) {
      root = await form({ to: "stellar", source: { ...source, relayer } });
      see(root);
      await fill(root, "aptos", "5", G);
      await press(root, "Continue");
      see(root);
      cleanup();
    }
    m.getRouteHealth.mockResolvedValue(down());
    root = await form({ to: "base" });
    await fill(root, "aptos", "5", EVM);
    see(root);
  });

  it("sending, and what stops it", async () => {
    connect();
    const stops: Array<() => void> = [
      () => m.findAptosWallet.mockReturnValue(null),
      () => m.aptosWalletOnMainnet.mockResolvedValue(false),
      () => serve({ "/api/aptos/build": [500, {}] }),
      () => m.currentAptosAccount.mockRejectedValue(new Error("x")),
      () => m.signAndSubmitAptos.mockReturnValue(new Promise(() => {})),
      () => m.aptosWalletOnMainnet.mockReturnValue(new Promise(() => {})),
    ];
    for (const stop of stops) {
      serve({ "/api/aptos/build": build });
      const root = await toBase();
      stop();
      await press(root, /^Pay /);
      see(root);
      cleanup();
      m.findAptosWallet.mockReset().mockReturnValue({ name: "Petra" });
      m.aptosWalletOnMainnet.mockReset().mockResolvedValue(true);
      m.currentAptosAccount.mockReset().mockResolvedValue(APT);
      m.signAndSubmitAptos.mockReset().mockResolvedValue(APT);
    }
    const classified = (kind: string, maybeSent: boolean, message: string) =>
      ({ kind, maybeSent, message, raw: message }) as never;
    expect([
      afterWalletError(classified("unknown", false, "Boom"), 6n, 5n),
      afterWalletError(classified("unknown", true, "Boom"), 5n, 5n),
      afterWalletError(classified("unknown", false, "Boom"), 5n, 5n),
      afterWalletError(classified("unknown", false, ""), 5n, 5n),
      nextDelivery({ kind: "idle" }, { status: "failed" }),
    ]).toMatchSnapshot();
  });

  it("receipts: forwarded and to Stellar", async () => {
    connect();
    serve({ "/api/aptos/build": build });
    let root = await toBase();
    await press(root, /^Pay /);
    see(root);
    cleanup();
    for (const status of [
      [200, { state: "pending" }],
      undefined,
      [200, { state: "complete", refusal: "bad message" }],
      [200, { state: "complete", delivered: true, recipient: G }],
    ] as Array<Answer | undefined>) {
      localStorage.clear();
      serve({
        "/api/aptos/build": build,
        ...(status ? { "/api/aptos/status": status } : {}),
      });
      root = await form({ to: "stellar" });
      await fill(root, "aptos", "5", G);
      await press(root, "Continue");
      await press(root, /^Pay /);
      await wait(600_000);
      see(root);
      cleanup();
    }
    // The sender finishes it, before the Stellar wallet has loaded.
    localStorage.clear();
    m.wallets = {
      connections: { aptos: aptosWallet, stellar: { walletName: "Freighter", address: G } },
      stellarKit: null,
    };
    serve({ "/api/aptos/build": build, "/api/aptos/status": [200, { state: "complete" }] });
    root = await form({ to: "stellar", source: { ...source, relayer: false } });
    await fill(root, "aptos", "5", G);
    await press(root, "Continue");
    await press(root, /^Pay /);
    await wait(5_000);
    await press(root, "Claim on Stellar");
    see(root);
  });
});

describe("English output of the Hyperliquid form", () => {
  const config = {
    available: true,
    reason: null,
    destinations: ["base", "solana", "arc"],
    maxUsdc: "100",
  };
  const quote = {
    amount: "20",
    recipientGets: "18.5",
    fees: { xebra: "0.1", delivery: "0.4", activation: "1", total: "1.5" },
    minimum: "5",
  };
  const step = (id: string, chainId = 42161) => ({
    id,
    tx: {
      kind: "hyperliquid",
      typedData: { domain: { chainId } },
      exchangeUrl: "https://hl.test",
      nonce: 1,
    },
  });
  const provider = { request: async () => "0xsig" };
  const connect = (p: object = provider) => {
    m.wallets = {
      connections: { evm: { walletName: "MetaMask", address: EVM, provider: p, chainId: 42161 } },
    };
  };
  const api = (extra: Record<string, Answer> = {}) =>
    serve({
      "/v1/quote": [200, quote],
      "/v1/transfers/hyperliquid/": [200, { state: "waiting" }],
      "/v1/transfers": [200, { steps: [step("burn"), step("fee")] }],
      ...extra,
    });
  const form = (extra: object = {}) => show(h(as(HyperliquidBridgeForm), { config, ...extra }));
  const review = async () => {
    const root = await form();
    await fill(root, "hyperliquid", "20", SOL);
    await press(root, "Continue");
    return root;
  };

  it("closed, form, errors and review", async () => {
    see(await form({ config: { ...config, available: false } }));
    cleanup();
    see(await form({ config: { ...config, available: false, reason: "Paused for now." } }));
    cleanup();
    see(await form());
    cleanup();
    connect();
    api();
    const root = await form();
    see(root);
    for (const amount of ["x", "90", "500"]) {
      await type(root, "hyperliquid-amount", amount);
      see(root);
    }
    await type(root, "hyperliquid-recipient", "nope");
    see(root);
    cleanup();
    see(await review());
    cleanup();
    for (const answer of [{ "/v1/quote": [400, {}] }, {}] as Array<Record<string, Answer>>) {
      serve(answer);
      const failed = await form();
      await type(failed, "hyperliquid-amount", "20");
      see(failed);
      cleanup();
    }
  });

  it("sending, and what stops it", async () => {
    const hang = () => new Promise<never>(() => {});
    let signed = 0;
    const stops: Array<() => void> = [
      () => api({ "/v1/transfers": [500, {}] }),
      () => api({ "/v1/transfers": [200, { steps: [] }] }),
      () => serve({ "/v1/quote": [200, quote] }),
      () => connect({ request: hang }),
      () => connect({ request: async () => 1 }),
      () => connect({ request: () => (signed++ ? hang() : Promise.resolve("0xsig")) }),
      () => m.submitSigned.mockReturnValue(hang()),
      () => m.submitSigned.mockResolvedValue({ ok: false, refused: true, message: "No." }),
      () => m.submitSigned.mockRejectedValue(new Error("x")),
    ];
    for (const stop of stops) {
      localStorage.clear();
      connect();
      api();
      stop();
      const root = await review();
      await press(root, /^Pay /);
      see(root);
      cleanup();
      m.submitSigned.mockReset().mockResolvedValue({ ok: true });
    }
    connect();
    api();
    const root = await review();
    vi.stubGlobal("fetch", hang);
    await press(root, /^Pay /);
    see(root);
  });

  it("your own address", async () => {
    connect();
    api();
    see(await form({ to: "base" }));
  });

  it("tracking: every state", async () => {
    connect();
    for (const status of [
      [200, { state: "waiting" }],
      [200, { state: "attesting" }],
      [200, { state: "delivering" }],
      [200, { state: "claimable", claimUrl: "/claim" }],
      [200, { state: "failed", claimUrl: "/claim", reason: null }],
      [200, { state: "delivered", deliveryTx: EVM_HASH }],
      [500, {}],
    ] as Answer[]) {
      localStorage.clear();
      api({ "/v1/transfers/hyperliquid/": status });
      const root = await review();
      await press(root, /^Pay /);
      await wait(600_000);
      see(root);
      cleanup();
    }
    localStorage.clear();
    api();
    m.submitSigned.mockResolvedValue({ ok: false, refused: false, message: "?" });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    const root = await review();
    await press(root, /^Pay /);
    see(root);
  });
});

describe("English output of the Sui screens", () => {
  const connect = () => {
    m.wallets = { sui: suiSigner };
  };
  const transfer = (extra: object = {}) =>
    show(h(as(SuiTransfer), { maxUsdc: "100", relayerEnabled: true, ...extra }));
  const stellarReview = async (extra: object = {}) => {
    const root = await transfer(extra);
    await fill(root, "sui", "5", G);
    await press(root, "Continue");
    return root;
  };
  const built: Record<string, Answer> = {
    "/api/sui-stellar/build": [200, { transaction: "tx" }],
    "/api/sui-evm/build": [200, { transaction: "tx" }],
  };

  it("the page's heading and notice", async () => {
    for (const evmDestinations of [[], ["base"], ["base", "arc", "polygon"]]) {
      see(await show(h(as(SuiClient), { maxUsdc: "100", relayerEnabled: true, evmDestinations })));
      cleanup();
    }
    see(await show(h(as(SuiClient), { maxUsdc: null, relayerEnabled: true })));
    cleanup();
    connect();
    see(await show(h(as(SuiClient), { maxUsdc: null, relayerEnabled: true })));
  });

  it("to Stellar: form, errors and review", async () => {
    see(await transfer({ embedded: true }));
    cleanup();
    connect();
    m.balance = 20_000_000n;
    let root = await transfer({ evmDestinations: ["base"] });
    see(root);
    for (const amount of ["x", "30", "0.01"]) {
      await type(root, "sui-amount", amount);
      see(root);
    }
    await type(root, "sui-recipient", "nope");
    see(root);
    m.balance = 0n;
    await type(root, "sui-amount", "5");
    see(root);
    cleanup();
    m.balance = 1_000_000_000n;
    for (const relayerEnabled of [true, false]) {
      root = await stellarReview({ relayerEnabled });
      see(root);
      cleanup();
    }
  });

  it("to Stellar: sending, and what stops it", async () => {
    connect();
    const stops: Array<() => void> = [
      () => serve({ "/api/sui-stellar/build": [500, {}] }),
      () => m.signAndExecuteSui.mockReturnValue(new Promise(() => {})),
      () => m.signAndExecuteSui.mockRejectedValue(new Error("User rejected the request")),
      () => m.signAndExecuteSui.mockRejectedValue(new Error("Boom")),
      () => {
        m.signAndExecuteSui.mockRejectedValue(new Error("Boom"));
        m.findBurnAfterFailure.mockReturnValue(new Promise(() => {}));
      },
      () => vi.stubGlobal("fetch", () => new Promise(() => {})),
    ];
    for (const stop of stops) {
      serve(built);
      const root = await stellarReview();
      stop();
      await press(root, /^Pay /);
      see(root);
      cleanup();
      m.signAndExecuteSui.mockReset().mockResolvedValue(DIGEST);
      m.findBurnAfterFailure.mockReset().mockResolvedValue({ kind: "none" });
    }
    serve(built);
    m.signAndExecuteSui.mockRejectedValue(new Error("Boom"));
    m.findBurnAfterFailure.mockResolvedValue({
      kind: "found",
      burn: { digest: DIGEST, destinationDomain: 27 },
    });
    const root = await stellarReview();
    await press(root, /^Pay /);
    see(root);
  });

  it("to Stellar: the receipt in every state", async () => {
    const base = {
      digest: DIGEST,
      attest: "pending",
      delivery: { kind: "idle" },
      relayerEnabled: true,
      recipient: null,
      stellarAddress: null,
      claiming: false,
      claimError: null,
      onClaim() {},
      onConnectStellar() {},
      onRetry() {},
      onReset() {},
    };
    for (const extra of [
      {},
      { attest: "complete", recipient: G },
      { attest: "complete", delivery: { kind: "completing" } },
      { attest: "complete", delivery: { kind: "stuck", message: "Why." } },
      { attest: "complete", relayerEnabled: false, recipient: G },
      { attest: "complete", relayerEnabled: false, stellarAddress: G, claimError: "No." },
      { attest: "complete", relayerEnabled: false, stellarAddress: G, claiming: true },
      { delivery: { kind: "done", hash: HASH }, address: G },
    ]) {
      see(await show(h(as(Progress), { ...base, ...extra })));
      cleanup();
    }
  });

  it("forwarded: form, errors, review and sending", async () => {
    const props = { signer: suiSigner, maxUsdc: "100", head: null, options: ["base", "solana"] };
    const form = (extra: object = {}) =>
      show(h(as(SuiForwarded), { ...props, to: "base", ...extra }));
    see(await form({ signer: null }));
    cleanup();
    m.balance = 20_000_000n;
    let root = await form();
    see(root);
    for (const amount of ["x", "30"]) {
      await type(root, "sui-evm-amount", amount);
      see(root);
    }
    m.balance = 0n;
    await type(root, "sui-evm-amount", "5");
    see(root);
    cleanup();
    m.balance = 1_000_000_000n;
    root = await form({ to: "solana" });
    await fill(root, "sui-evm", "5", SOL);
    await press(root, "Continue");
    see(root);
    cleanup();
    const review = async () => {
      const r = await form();
      await fill(r, "sui-evm", "5", EVM);
      await press(r, "Continue");
      return r;
    };
    const stops: Array<() => void> = [
      () => serve({ "/api/sui-evm/build": [500, {}] }),
      () => m.signAndExecuteSui.mockReturnValue(new Promise(() => {})),
      () => m.signAndExecuteSui.mockRejectedValue(new Error("Boom")),
      () => {
        m.signAndExecuteSui.mockRejectedValue(new Error("Boom"));
        m.findBurnAfterFailure.mockReturnValue(new Promise(() => {}));
      },
      () => vi.stubGlobal("fetch", () => new Promise(() => {})),
    ];
    for (const stop of stops) {
      serve(built);
      root = await review();
      see(root);
      stop();
      await press(root, /^Pay /);
      see(root);
      cleanup();
      m.signAndExecuteSui.mockReset().mockResolvedValue(DIGEST);
      m.findBurnAfterFailure.mockReset().mockResolvedValue({ kind: "none" });
    }
    m.getRouteHealth.mockResolvedValue(down());
    root = await form();
    await fill(root, "sui-evm", "5", EVM);
    see(root);
    cleanup();
    m.getRouteHealth.mockResolvedValue(health());
    serve(built);
    m.signAndExecuteSui.mockRejectedValue(new Error("Boom"));
    m.findBurnAfterFailure.mockResolvedValue({
      kind: "found",
      burn: { digest: DIGEST, destinationDomain: 6 },
    });
    root = await review();
    await press(root, /^Pay /);
    see(root);
  });

  it("forwarded: the receipt in every state", async () => {
    const destination = {
      id: "base",
      name: "Base",
      explorerTxUrl: (x: string) => `https://x/${x}`,
      claimCost: "a little ETH",
    };
    const base = {
      from: "sui",
      sourceName: "Sui",
      tx: DIGEST,
      burnUrl: "https://burn",
      destination,
      claimHref: "/claim",
      eta: "Soon.",
      address: EVM,
      onReset() {},
    };
    for (const [delivery, extra] of [
      [null, {}],
      [{ status: "unknown", reason: "x" }, {}],
      [{ status: "known", state: "waiting" }, { saved: false }],
      [{ status: "known", state: "forwarding" }, {}],
      [{ status: "known", state: "failed" }, {}],
      [{ status: "known", state: "claimable" }, {}],
      [{ status: "known", state: "delivered", forwardTxHash: EVM_HASH }, {}],
    ] as const) {
      see(await show(h(as(ForwardedProgress), { ...base, ...extra, delivery })));
      cleanup();
    }
    expect(
      feeRows(5_000_000n, {
        ok: true,
        deliveryFee: 1n,
        speedFee: 1n,
        xebraFee: 1n,
      } as never).map((r) => r.label),
    ).toMatchSnapshot();
  });
});
