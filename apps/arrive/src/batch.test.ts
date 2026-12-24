import { describe, expect, it, vi } from "vitest";
import { Batch, matchDeliveries } from "./batch.js";
import type { BatchNet } from "./lib/batch-net.js";
import type { Delivery } from "./lib/circle.js";
import type { PricedPayment } from "./lib/stellar.js";
import { type Payment, check, parseList } from "./payments.js";

const A = `0x${"Aa".repeat(20)}`;
const B = `0x${"bb".repeat(20)}`;
const price = { maxFee: 10n, fee: 1_000_000n, burned: 1_900_000n };
const LIST: Payment[] = [
  { chain: "base", address: A, amount: 2_000_000n },
  { chain: "arc", address: B, amount: 3_000_000n },
];
const report = (over: Partial<Delivery> = {}): Delivery => ({
  domain: 6,
  recipient: A.toLowerCase(),
  burned: 1_900_000n,
  state: "delivered",
  tx: "0x1",
  ...over,
});
const both = [report(), report({ domain: 26, recipient: B, tx: "0x2" })];

function setup(over: Partial<BatchNet> = {}) {
  const net = {
    price: vi.fn(async (p: Payment[]) => p.map((x) => ({ ...x, price }))),
    open: vi.fn(async () => "secret"),
    pay: vi.fn(async () => "hash"),
    deliveries: vi.fn(async () => both),
    isRefusal: (e: unknown) => e instanceof Error && e.message === "refused",
    ...over,
  } as unknown as BatchNet;
  return { batch: new Batch(async () => net, 1), net };
}

describe("Batch", () => {
  it("pays the whole list in one transaction and follows each payment", async () => {
    const { batch, net } = setup();
    await batch.pay(LIST);
    expect(net.open).toHaveBeenCalledWith(5_000_000n);
    expect(net.pay).toHaveBeenCalledTimes(1);
    expect(batch.get()).toMatchObject({ stage: "done", error: null });
    expect(batch.get().arrived.map((a) => a.state)).toEqual(["delivered", "delivered"]);
  });

  it("spoils only the last payment, and says nobody was paid", async () => {
    const pay = vi.fn().mockRejectedValueOnce(new Error("refused")).mockResolvedValue("hash");
    const { batch, net } = setup({ pay });
    await batch.pay(LIST, { spoil: true });
    const sent = pay.mock.calls[0]?.[1] as PricedPayment[];
    expect(sent.map((p) => p.price.fee)).toEqual([1_000_000n, 0n]);
    expect(batch.get()).toMatchObject({ stage: "idle", refused: true, error: null });
    // The money is still in the same account, so the real batch needs no new one.
    await batch.pay(LIST);
    expect(net.open).toHaveBeenCalledTimes(1);
    expect(batch.get().stage).toBe("done");
  });

  it("does not call an outage a refusal", async () => {
    const { batch } = setup({ pay: vi.fn().mockRejectedValue(new Error("offline")) });
    await batch.pay(LIST, { spoil: true });
    expect(batch.get()).toMatchObject({ stage: "idle", refused: false, error: "offline" });
  });

  it("words a dropped connection plainly, and does not reuse an account that may be empty", async () => {
    const pay = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue("hash");
    const { batch, net } = setup({ pay });
    await batch.pay(LIST);
    expect(batch.get().error).toBe("The network did not answer. Try again.");
    await batch.pay(LIST);
    expect(net.open).toHaveBeenCalledTimes(2);
  });

  it("does not pass off a refused price as the refused batch", async () => {
    const { batch } = setup({ price: vi.fn().mockRejectedValue(new Error("refused")) });
    await batch.pay(LIST, { spoil: true });
    expect(batch.get()).toMatchObject({
      refused: false,
      error: expect.stringContaining("refused"),
    });
  });

  it("never offers to pay again because a delivery could not be read", async () => {
    const deliveries = vi.fn().mockRejectedValueOnce(new Error("busy")).mockResolvedValue(both);
    const { batch, net } = setup({ deliveries });
    await batch.pay(LIST);
    expect(batch.get()).toMatchObject({ stage: "done", error: null });
    expect(net.pay).toHaveBeenCalledTimes(1);
  });
});

describe("matchDeliveries", () => {
  const paid = LIST.map((p) => ({ ...p, price }));

  it("matches by chain, address and amount, whatever order they come in", () => {
    expect(matchDeliveries(paid, [...both].reverse()).map((a) => a.link?.slice(-3))).toEqual([
      "0x1",
      "0x2",
    ]);
    expect(matchDeliveries(paid, [report({ burned: 5n })])[0]?.state).toBe("waiting");
  });

  it("uses each report once, so one delivery cannot stand for two identical payments", () => {
    const [p] = paid;
    if (!p) throw new Error("no payment");
    expect(matchDeliveries([p, p], [report()]).map((a) => a.state)).toEqual([
      "delivered",
      "waiting",
    ]);
  });
});

describe("the list", () => {
  it.each([
    ["", "3"],
    ["0x12", "3"],
    [`0x${"0".repeat(40)}`, "3"],
    [A, "2.99"],
    [A, "101"],
    [A, "two"],
  ])("refuses address %j with amount %j", (address, amount) => {
    expect(check({ id: 1, chain: "arc", address, amount })).toHaveProperty("problem");
  });

  it("reads a pasted list in any column order", () => {
    expect(parseList(`base, ${A}, 2\n\n${B}\t3.5\tArc\n`)).toEqual([
      { chain: "base", address: A, amount: "2" },
      { chain: "arc", address: B, amount: "3.5" },
    ]);
  });

  it("takes none of a list when one line cannot be read or it is too long", () => {
    expect(parseList(`base, ${A}, 2\nsolana, ${B}, 2`)).toEqual({
      problem: expect.stringContaining("Line 2"),
    });
    expect(parseList(Array(6).fill(`base ${A} 2`).join("\n"))).toHaveProperty("problem");
  });
});
