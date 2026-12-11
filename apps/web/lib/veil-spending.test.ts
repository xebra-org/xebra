import { Keypair, MuxedAccount } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import {
  VEIL_SPENDING_KEY,
  VEIL_SPENDING_MIN_XLM,
  parseSpendingAddress,
  readSpendingAccount,
  recallVeilSpending,
  rememberVeilSpending,
  spendingAccountProblem,
  veilSpendFrom,
} from "./veil-spending";

const WALLET = "CCR6YO37MPPWN2764D35MQ6RUMV23S4VNF4VT4JQSUXBVGGYKHXGFZ36";
const OTHER_WALLET = "CBFPNKGW74AVIC6JKUABIRWI2B4ZJWPSJTVGQD2VTMGCK3BSRR2AW7JC";
const G = Keypair.random().publicKey();
const HORIZON = "https://horizon.example";

function memory(seed: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(seed));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  };
}

const broken = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
} as unknown as Storage;

describe("parseSpendingAddress", () => {
  it("takes a G address, trimmed", () => {
    expect(parseSpendingAddress(`  ${G}\n`)).toEqual({ address: G, problem: null });
  });

  it("says nothing about an empty field", () => {
    expect(parseSpendingAddress("  ")).toEqual({ address: null, problem: null });
  });

  it("explains the wallet address, the one people have to hand", () => {
    const r = parseSpendingAddress(WALLET);
    expect(r.address).toBeNull();
    expect(r.problem).toMatch(/wallet address \(C…\)/);
    expect(r.problem).toMatch(/starts with G/);
  });

  it("warns about a secret key and never returns it", () => {
    const secret = Keypair.random().secret();
    const r = parseSpendingAddress(secret);
    expect(r.address).toBeNull();
    expect(r.problem).toMatch(/secret key/i);
    expect(r.problem).not.toContain(secret);
  });

  it("refuses an M address, which is not an account Veil spends from", () => {
    const muxed = new MuxedAccount(
      { accountId: () => G, sequenceNumber: () => "0" } as never,
      "7",
    ).accountId();
    expect(parseSpendingAddress(muxed).address).toBeNull();
  });

  it("refuses a mistyped address", () => {
    const typo = `${G.slice(0, -1)}${G.endsWith("A") ? "B" : "A"}`;
    const r = parseSpendingAddress(typo);
    expect(r.address).toBeNull();
    expect(r.problem).toMatch(/not a Stellar address/);
  });
});

describe("veilSpendFrom", () => {
  const base = { sendsWithVeil: true, wallet: WALLET, source: "spending" as const, spending: G };

  it("is the spending account only when Veil is connected and the person chose it", () => {
    expect(veilSpendFrom(base)).toBe(G);
    expect(veilSpendFrom({ ...base, source: "wallet" })).toBe(WALLET);
  });

  it("is null, never the wallet, while the chosen spending account has no usable address", () => {
    expect(veilSpendFrom({ ...base, spending: null })).toBeNull();
  });

  it("leaves Freighter and LOBSTR on the connected address whatever Veil had chosen", () => {
    expect(veilSpendFrom({ ...base, sendsWithVeil: false, wallet: G })).toBe(G);
    expect(veilSpendFrom({ ...base, sendsWithVeil: false })).toBe(WALLET);
  });

  it("is null with nothing connected", () => {
    expect(veilSpendFrom({ ...base, wallet: null })).toBeNull();
  });
});

describe("remembering the choice, per Veil wallet", () => {
  it("defaults to the wallet balance", () => {
    expect(recallVeilSpending(WALLET, memory())).toEqual({ source: "wallet", address: "" });
  });

  it("keeps each wallet's own choice and address", () => {
    const s = memory();
    rememberVeilSpending(WALLET, { source: "spending", address: G }, s);
    rememberVeilSpending(OTHER_WALLET, { source: "wallet", address: "" }, s);
    expect(recallVeilSpending(WALLET, s)).toEqual({ source: "spending", address: G });
    expect(recallVeilSpending(OTHER_WALLET, s)).toEqual({ source: "wallet", address: "" });
  });

  it("never stores anything that is not a G address", () => {
    const s = memory();
    const secret = Keypair.random().secret();
    rememberVeilSpending(WALLET, { source: "spending", address: secret }, s);
    expect(s.getItem(VEIL_SPENDING_KEY)).not.toContain(secret);
    expect(recallVeilSpending(WALLET, s)).toEqual({ source: "spending", address: "" });
  });

  it("ignores damaged or blocked storage", () => {
    const bad = memory({ [VEIL_SPENDING_KEY]: "{not json" });
    expect(recallVeilSpending(WALLET, bad)).toEqual({ source: "wallet", address: "" });
    expect(recallVeilSpending(WALLET, broken)).toEqual({ source: "wallet", address: "" });
    expect(() =>
      rememberVeilSpending(WALLET, { source: "spending", address: G }, broken),
    ).not.toThrow();
  });
});

describe("readSpendingAccount", () => {
  const PASSPHRASE = "Public Global Stellar Network ; September 2015";
  const ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
  const SAC = "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";

  function horizon(status: number, body: unknown = {}) {
    return vi.fn(async () => new Response(JSON.stringify(body), { status }));
  }
  const usdc = (balance: () => Promise<bigint>) => ({
    sacAddress: SAC,
    networkPassphrase: PASSPHRASE,
    balance: vi.fn(balance),
  });
  const native = { asset_type: "native", balance: "3.0000000", selling_liabilities: "0.0000000" };
  const trustline = (issuer: string) => ({
    asset_type: "credit_alphanum4",
    asset_code: "USDC",
    asset_issuer: issuer,
    balance: "2.1000000",
  });
  const account = (...lines: object[]) => ({
    subentry_count: lines.length,
    num_sponsoring: 0,
    num_sponsored: 0,
    balances: [...lines, native],
  });
  /** All mainnet.sorobanrpc.com says for an account with no USDC trustline. */
  const NO_TRUSTLINE = async (): Promise<bigint> => {
    throw new Error("HostError: Error(Contract, #13)");
  };

  it("reads USDC and the XLM left after the reserve", async () => {
    const fetch = horizon(200, account(trustline(ISSUER)));
    const read = usdc(async () => 21_000_000n);
    await expect(readSpendingAccount(HORIZON, G, read, fetch)).resolves.toEqual({
      exists: true,
      usdc: 21_000_000n,
      // 3 XLM less 1 (two base reserves) and 0.5 (the USDC trustline).
      xlmFree: 15_000_000n,
    });
    expect(fetch).toHaveBeenCalledWith(`${HORIZON}/accounts/${G}`, expect.anything());
  });

  it("says the account does not exist on a 404, without reading USDC", async () => {
    const read = usdc(async () => 1n);
    await expect(readSpendingAccount(HORIZON, G, read, horizon(404))).resolves.toEqual({
      exists: false,
      usdc: null,
      xlmFree: 0n,
    });
    expect(read.balance).not.toHaveBeenCalled();
  });

  it("knows there is no USDC trustline from the account's balances, not from an error", async () => {
    const read = usdc(NO_TRUSTLINE);
    await expect(
      readSpendingAccount(HORIZON, G, read, horizon(200, account())),
    ).resolves.toMatchObject({ exists: true, usdc: null });
    expect(read.balance).not.toHaveBeenCalled();
  });

  it("does not take another issuer's USDC for Circle's", async () => {
    const other = Keypair.random().publicKey();
    const read = usdc(NO_TRUSTLINE);
    await expect(
      readSpendingAccount(HORIZON, G, read, horizon(200, account(trustline(other)))),
    ).resolves.toMatchObject({ exists: true, usdc: null });
  });

  it("throws on an outage rather than reporting an empty account", async () => {
    await expect(
      readSpendingAccount(
        HORIZON,
        G,
        usdc(async () => 1n),
        horizon(503),
      ),
    ).rejects.toThrow();
    await expect(
      readSpendingAccount(
        HORIZON,
        G,
        usdc(async () => {
          throw new Error("fetch failed");
        }),
        horizon(200, account(trustline(ISSUER))),
      ),
    ).rejects.toThrow("fetch failed");
  });

  it("does not hang on a balance read that never answers", async () => {
    vi.useFakeTimers();
    try {
      const read = usdc(() => new Promise<bigint>(() => {}));
      const result = expect(
        readSpendingAccount(HORIZON, G, read, horizon(200, account(trustline(ISSUER)))),
      ).rejects.toThrow();
      await vi.advanceTimersByTimeAsync(15_000);
      await result;
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("spendingAccountProblem", () => {
  const ok = { exists: true, usdc: 20_000_000n, xlmFree: VEIL_SPENDING_MIN_XLM };

  it("is quiet for an account that can send", () => {
    expect(spendingAccountProblem(ok)).toBeNull();
  });

  it("says what to do for a missing account, no trustline, or no XLM for the fee", () => {
    expect(spendingAccountProblem({ ...ok, exists: false })).toMatch(/not on Stellar yet.*XLM/s);
    expect(spendingAccountProblem({ ...ok, usdc: null })).toMatch(/no USDC/);
    expect(spendingAccountProblem({ ...ok, xlmFree: VEIL_SPENDING_MIN_XLM - 1n })).toMatch(
      /XLM to pay the network fee/,
    );
  });
});
