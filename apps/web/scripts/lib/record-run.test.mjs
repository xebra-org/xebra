import { describe, expect, it, vi } from "vitest";

// No chain is read: every reader answers at once with nothing found.
vi.mock("@xebra/sdk/core", () => ({
  EVM_CHAINS: { base: { id: "base" } },
  isXebraTagged: () => false,
}));
const none = async (cursor) => ({ found: [], cursor });
vi.mock("./chain-readers.mjs", () => ({
  ARC_FIRST_BLOCK: 1n,
  DOMAINS: {},
  arcTransfers: vi.fn(async () => ({ found: [], cursor: 99n })),
  stellarTransfers: vi.fn(none),
  stellarRelayedTransfers: vi.fn(async () => ({ found: [], cursor: { G1: "5" } })),
  solanaFeeTransfers: vi.fn(none),
  suiFeeTransfers: vi.fn(none),
  aptosFeeTransfers: vi.fn(none),
  evmFeeTransfers: vi.fn(none),
  stellarLayerZeroTransfers: vi.fn(none),
  withDelivery: vi.fn(async (t) => t),
  contractCounts: vi.fn(async () => ({})),
}));

const { withDelivery } = await import("./chain-readers.mjs");
const { LIVE_FEE_ADDRESSES, feeAddressesFor, runRecord } = await import("./record-run.mjs");

describe("fee addresses", () => {
  it("falls back to the live site's address, and says so", () => {
    const warn = vi.fn();
    expect(feeAddressesFor("sui", undefined, warn)).toEqual(LIVE_FEE_ADDRESSES.sui);
    expect(feeAddressesFor("sui", "  ", warn)).toEqual(LIVE_FEE_ADDRESSES.sui);
    expect(warn).toHaveBeenCalledTimes(2);
  });
  it("reads a changed address and the old one, without repeats", () => {
    const next = "0xabc";
    expect(feeAddressesFor("aptos", next)).toEqual([next, ...LIVE_FEE_ADDRESSES.aptos]);
    const live = LIVE_FEE_ADDRESSES.evm[0].toLowerCase();
    expect(feeAddressesFor("evm", live)).toHaveLength(LIVE_FEE_ADDRESSES.evm.length);
  });
});

describe("a run", () => {
  const base = { backfill: [], fees: {}, warn: () => {}, log: () => {} };

  it("moves each source's cursor on and keeps the rows it already had", async () => {
    const row = {
      id: "stellar:1",
      source: "stellar",
      proof: "contract",
      sourceTx: "t1",
      at: "2026-11-01T00:00:00Z",
      domain: null,
    };
    const out = await runRecord({
      ...base,
      state: { cursors: { stellar: "7" }, transfers: [row] },
    });
    expect(out.transfers.map((t) => t.id)).toEqual(["stellar:1"]);
    expect(out.cursors.arc).toBe("99");
    expect(out.cursors["stellar-relayed"]).toBe(JSON.stringify({ G1: "5" }));
    expect(out.totals.transfers).toBe(1);
  });

  it("looks up the delivery of each row without one, and one that cannot be read stops nothing", async () => {
    const row = (n, more = {}) => ({
      id: `stellar:${n}`,
      source: "stellar",
      proof: "contract",
      sourceTx: `t${n}`,
      at: `2026-11-0${n}T00:00:00Z`,
      domain: null,
      ...more,
    });
    withDelivery.mockClear();
    withDelivery.mockImplementation(async (t) => {
      if (t.id === "stellar:1") throw new Error("Circle 503");
      return { ...t, deliveryTx: "m2", deliveryTxUrl: "https://x.example/m2" };
    });
    const out = await runRecord({
      ...base,
      state: { transfers: [row(1), row(2), row(3, { deliveryTx: "m3" })] },
    });
    const byId = Object.fromEntries(out.transfers.map((t) => [t.id, t.deliveryTx]));
    expect(byId).toEqual({ "stellar:1": undefined, "stellar:2": "m2", "stellar:3": "m3" });
    // The one already delivered is not asked about again.
    expect(withDelivery.mock.calls.map(([t]) => t.id).sort()).toEqual(["stellar:1", "stellar:2"]);
    withDelivery.mockImplementation(async (t) => t);
  });

  it("leaves a source it ran out of time for at its old cursor, and records no error", async () => {
    const warn = vi.fn();
    const out = await runRecord({
      ...base,
      warn,
      deadlineMs: 0,
      state: { cursors: { arc: "5" }, transfers: [] },
    });
    expect(out.cursors.arc).toBe("5");
    expect(warn.mock.calls.some(([m]) => String(m).includes("out of time"))).toBe(true);
  });
});

describe("a reader that stops part way", () => {
  it("keeps what it read, moves the cursor, and says it is behind", async () => {
    const { evmFeeTransfers } = await import("./chain-readers.mjs");
    vi.mocked(evmFeeTransfers).mockImplementationOnce(async () => ({
      found: [
        {
          id: "base:0xfee:1",
          source: "base",
          proof: "fee-payment",
          sourceTx: "0xburn",
          feeTx: "0xfee",
          at: "2026-12-04T00:00:00Z",
          domain: null,
        },
      ],
      cursor: 500n,
      behind: "read up to block 499 of 900; out of time",
    }));
    const out = await runRecord({
      backfill: [],
      fees: {},
      warn: () => {},
      log: () => {},
      state: { cursors: { "evm:base": "100" }, transfers: [] },
    });
    expect(out.cursors["evm:base"]).toBe("500");
    expect(out.transfers).toHaveLength(1);
    expect(out.lastRunErrors).toContainEqual(
      expect.objectContaining({ source: "evm:base", message: expect.stringContaining("499") }),
    );
    expect(vi.mocked(evmFeeTransfers).mock.lastCall?.[4]).toEqual({ until: expect.any(Number) });
  });
});

describe("how long an EVM chain may be read", () => {
  const base = { state: {}, backfill: [], fees: {}, warn: () => {}, log: () => {} };

  /** Minutes from now until the time the EVM reader is told to stop at. */
  const allowed = async (options) => {
    const { evmFeeTransfers } = await import("./chain-readers.mjs");
    vi.mocked(evmFeeTransfers).mockClear();
    const before = Date.now();
    await runRecord({ ...base, ...options });
    const { until } = vi.mocked(evmFeeTransfers).mock.calls[0][4];
    return Math.round((until - before) / 60_000 / 0.25) * 0.25;
  };

  it("is three quarters of two minutes unless the caller allows more", async () => {
    expect(await allowed({})).toBe(1.5);
  });

  it("is longer for a job that runs seldom, so a long backlog is worked off", async () => {
    expect(await allowed({ evmBudgetMs: 20 * 60_000 })).toBe(15);
  });
});
