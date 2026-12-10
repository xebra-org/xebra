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
  function horizon(status: number, body: unknown = {}) {
    return vi.fn(async () => new Response(JSON.stringify(body), { status }));
  }
  const account = {
    subentry_count: 1,
    num_sponsoring: 0,
    num_sponsored: 0,
    balances: [{ asset_type: "native", balance: "3.0000000", selling_liabilities: "0.0000000" }],
  };

  it("reads USDC and the XLM left after the reserve", async () => {
    const fetch = horizon(200, account);
    const usdc = vi.fn(async () => 21_000_000n);
    await expect(readSpendingAccount(HORIZON, G, usdc, fetch)).resolves.toEqual({
      exists: true,
      usdc: 21_000_000n,
      // 3 XLM less 1 (two base reserves) and 0.5 (the USDC trustline).
      xlmFree: 15_000_000n,
    });
    expect(fetch).toHaveBeenCalledWith(`${HORIZON}/accounts/${G}`, expect.anything());
  });

  it("says the account does not exist on a 404, without reading USDC", async () => {
    const usdc = vi.fn(async () => 1n);
    await expect(readSpendingAccount(HORIZON, G, usdc, horizon(404))).resolves.toEqual({
      exists: false,
      usdc: null,
      xlmFree: 0n,
    });
    expect(usdc).not.toHaveBeenCalled();
  });

  it("reads a missing trustline as no USDC trustline, not as zero", async () => {
    const usdc = vi.fn(async () => {
      throw new Error("HostError: ... trustline entry is missing for account ...");
    });
    await expect(
      readSpendingAccount(HORIZON, G, usdc, horizon(200, account)),
    ).resolves.toMatchObject({ exists: true, usdc: null });
  });

  it("throws on an outage rather than reporting an empty account", async () => {
    await expect(readSpendingAccount(HORIZON, G, async () => 1n, horizon(503))).rejects.toThrow();
    await expect(
      readSpendingAccount(
        HORIZON,
        G,
        async () => {
          throw new Error("fetch failed");
        },
        horizon(200, account),
      ),
    ).rejects.toThrow("fetch failed");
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
