import { describe, expect, it, vi } from "vitest";
import { ACTS, Demo, type Store } from "./demo.js";
import type { Keys, Net } from "./lib/net.js";
import { DEFAULT_ORDER, type Order } from "./order.js";

const SEND = DEFAULT_ORDER.amount;

const KEYS: Keys = { arc: "0x01", you: "you", stranger: "stranger" };
const receipt = { outcome: "deposited" as const, amount: 20n, fee: 1n, shares: 19n };

function setup(over: Partial<Net> = {}, saved: Keys | null = null, order?: Order) {
  const net = {
    newKeys: vi.fn(() => KEYS),
    accounts: () => ({ arc: "0xarc", you: "G" }),
    open: vi.fn(async () => {}),
    openStranger: vi.fn(async () => {}),
    buyUsdc: vi.fn(async () => "buy"),
    sendToArc: vi.fn(async () => "move"),
    landedOnArc: vi.fn(async () => {}),
    balances: vi.fn(async () => ({ arc: SEND, usdc: 0n, shares: 0n })),
    burn: vi.fn(async () => "0xburn"),
    burnFromWallet: vi.fn(async () => "0xwallet"),
    attested: vi.fn(async () => ({ message: new Uint8Array(1), attestation: new Uint8Array(1) })),
    tryToTake: vi.fn(async () => {}),
    arrive: vi.fn(async () => ({ hash: "arrive", receipt })),
    vaultRefuses: vi.fn(async () => {}),
    arrivePlain: vi.fn(async () => ({ hash: "plain", receipt })),
    ...over,
  } as unknown as Net;
  const store: Store = { load: () => saved, save: vi.fn() };
  return { demo: new Demo(async () => net, store, order), net, store };
}

describe("Demo", () => {
  it("plays both acts, asking the vault for too much only in the second", async () => {
    const { demo, net } = setup();
    for (const act of ["fund", "send", "break", "take"] as const) {
      await demo.run(act);
      expect(demo.get()).toMatchObject({ act, running: false, error: null });
      for (const id of ACTS[act]) expect(demo.get().done).toContain(id);
    }
    expect(vi.mocked(net.burn).mock.calls.map((c) => c[2])).toEqual([
      { greedy: false },
      { greedy: true },
    ]);
    expect(demo.get().shares).toBe(19n);
    expect(demo.get().links.takePlain).toMatch(/tx\/plain$/);
  });

  it("starts again from the step that failed, not from the beginning", async () => {
    const attested = vi
      .fn()
      .mockRejectedValueOnce(new Error("Circle has not signed"))
      .mockResolvedValue({ message: new Uint8Array(1), attestation: new Uint8Array(1) });
    const { demo, net } = setup({ attested });
    await demo.run("fund");
    await demo.run("send");
    expect(demo.get()).toMatchObject({ running: false, error: "Circle has not signed" });
    await demo.retry();
    expect(demo.get().error).toBeNull();
    // A second burn would send the money twice.
    expect(net.burn).toHaveBeenCalledTimes(1);
  });

  it("does not call an arrival that missed the vault a success", async () => {
    const missed = { hash: "x", receipt: { ...receipt, outcome: "fallback" as const } };
    const { demo } = setup({ arrive: vi.fn(async () => missed) });
    await demo.run("fund");
    await demo.run("send");
    expect(demo.get().error).toMatch(/did not reach the vault/);
    expect(demo.get().done).not.toContain("arrive");
  });

  it("finishes the act when only the balances cannot be read", async () => {
    const balances = vi.fn().mockRejectedValue(new Error("busy"));
    const { demo } = setup({ balances });
    await demo.run("fund");
    expect(demo.get()).toMatchObject({ error: null, running: false, balances: null });
  });

  it("gets the money an order needs, and sends exactly that order", async () => {
    const order = { amount: 7_500_000n, beneficiary: "GFRIEND" };
    const { demo, net } = setup({}, null, order);
    await demo.run("fund");
    await demo.run("send");
    expect(vi.mocked(net.buyUsdc).mock.calls[0]?.[1]).toBe(85_000_000n);
    expect(vi.mocked(net.burn).mock.calls[0]?.[1]).toEqual(order);
  });

  it("asks for no test money when the visitor signs with their own wallet", async () => {
    const { demo, net } = setup({}, null, { amount: SEND, beneficiary: "GFRIEND" });
    await demo.run("wallet");
    expect(demo.get()).toMatchObject({ error: null, shares: 19n });
    expect(net.buyUsdc).not.toHaveBeenCalled();
    expect(net.attested).toHaveBeenCalledWith("0xwallet");
  });

  it("can go back to test money after a no in the wallet", async () => {
    const burnFromWallet = vi.fn().mockRejectedValue(new Error("You said no"));
    const { demo } = setup({ burnFromWallet });
    await demo.run("wallet");
    expect(demo.get().error).toBe("You said no");
    await demo.run("fund");
    await demo.run("send");
    expect(demo.get()).toMatchObject({ error: null, act: "send", shares: 19n });
  });

  it("runs one act at a time", async () => {
    const { demo, net } = setup();
    await Promise.all([demo.run("fund"), demo.run("fund")]);
    expect(net.open).toHaveBeenCalledTimes(1);
  });

  it("keeps funded accounts over a reload, and drops ones that cannot pay", async () => {
    const kept = setup({}, KEYS);
    await kept.demo.restore();
    expect(kept.demo.get().act).toBe("fund");

    const balances = vi.fn(async () => ({ arc: SEND - 1n, usdc: 0n, shares: 0n }));
    const spent = setup({ balances }, KEYS);
    await spent.demo.restore();
    expect(spent.demo.get()).toMatchObject({ act: null, running: false, error: null });
    expect(spent.store.save).toHaveBeenCalledWith(null);
  });
});
