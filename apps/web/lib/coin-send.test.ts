import { describe, expect, it, vi } from "vitest";
import {
  coinsFor,
  isCoinPair,
  isOftCoin,
  movingStep,
  scanUrl,
  submitFeeAfter,
  weiToHex,
  withCoinRoutes,
} from "./coin-send";

const routes = [
  { from: "stellar", to: "arbitrum", coins: ["USDC", "USDT0"] },
  { from: "stellar", to: "base", coins: undefined },
  { from: "ethereum", to: "stellar", coins: ["USDT0", "PYUSD", "USDe"] },
];

describe("coinsFor", () => {
  it("puts USDC first and lists the rest once, in the API's order", () => {
    expect(coinsFor(routes, "ethereum", "stellar")).toEqual(["USDC", "USDT0", "PYUSD", "USDe"]);
    expect(coinsFor(routes, "stellar", "arbitrum")).toEqual(["USDC", "USDT0"]);
  });
  it("offers only USDC where the API lists no other coin, or no route", () => {
    expect(coinsFor(routes, "stellar", "base")).toEqual(["USDC"]);
    expect(coinsFor(routes, "stellar", "nowhere")).toEqual(["USDC"]);
  });
  it("leaves USDC out where it cannot go and another coin can", () => {
    const out = [{ from: "stellar", to: "ethereum", coins: ["USDT0", "sUSDe"] }];
    expect(coinsFor(out, "stellar", "ethereum", false)).toEqual(["USDT0", "sUSDe"]);
    // Nothing else listed: the USDC form explains the route itself.
    expect(coinsFor([], "stellar", "ethereum", false)).toEqual(["USDC"]);
  });
});

describe("withCoinRoutes", () => {
  const map = { stellar: ["base", "monad"], ink: ["stellar"] };
  it("adds the chains only a LayerZero coin reaches, after the USDC ones", () => {
    expect(
      withCoinRoutes(map, [
        { from: "stellar", to: "monad", coins: ["USDC", "USDT0"] },
        { from: "stellar", to: "ethereum", coins: ["USDT0", "PYUSD"] },
        { from: "stellar", to: "ink", coins: ["USDT0"] },
      ]),
    ).toEqual({ stellar: ["base", "monad", "ethereum", "ink"], ink: ["stellar"] });
  });
  it("adds nothing for USDC alone, for a pair LayerZero does not run on, or for an unknown source", () => {
    expect(
      withCoinRoutes(map, [
        { from: "stellar", to: "ethereum", coins: ["USDC"] },
        { from: "stellar", to: "solana", coins: ["USDT0"] },
        { from: "sei", to: "stellar", coins: ["USDT0"] },
      ]),
    ).toEqual(map);
  });
});

describe("isCoinPair", () => {
  it("is only Stellar with an EVM chain, either way round", () => {
    expect(isCoinPair("stellar", "arbitrum")).toBe(true);
    expect(isCoinPair("ethereum", "stellar")).toBe(true);
    expect(isCoinPair("stellar", "solana")).toBe(false);
    expect(isCoinPair("base", "arbitrum")).toBe(false);
    expect(
      coinsFor([{ from: "stellar", to: "solana", coins: ["USDT0"] }], "stellar", "solana"),
    ).toEqual(["USDC"]);
  });
});

describe("helpers", () => {
  it("knows the LayerZero coins", () => {
    expect(["USDT0", "PYUSD", "USDe", "sUSDe"].every(isOftCoin)).toBe(true);
    expect(isOftCoin("USDC")).toBe(false);
  });
  it("writes wei as the hex a wallet takes", () => {
    expect(weiToHex("0")).toBe("0x0");
    expect(weiToHex("255")).toBe("0xff");
    expect(weiToHex("1000000000000000000")).toBe("0xde0b6b3a7640000");
  });
  it("maps a status to the stripe it is on", () => {
    expect(movingStep("pending")).toBe(1);
    expect(movingStep("delivering")).toBe(2);
    expect(movingStep("delivered")).toBe(4);
    expect(movingStep("failed")).toBe(1);
  });
  it("links the send on LayerZero Scan", () => {
    expect(scanUrl("abc")).toBe("https://layerzeroscan.com/tx/abc");
  });
});

describe("submitFeeAfter", () => {
  it("does not submit the fee until the send is in a ledger", async () => {
    const order: string[] = [];
    let land = () => {};
    const landed = new Promise<void>((r) => {
      land = () => {
        order.push("landed");
        r();
      };
    });
    const paid = submitFeeAfter(
      () => landed,
      async () => order.push("fee"),
    );
    await Promise.resolve();
    expect(order).toEqual([]);
    land();
    await paid;
    expect(order).toEqual(["landed", "fee"]);
  });

  it("tries again when the network turns the fee away, then gives up", async () => {
    const submit = vi
      .fn()
      .mockRejectedValueOnce(new Error("TRY_AGAIN_LATER"))
      .mockResolvedValue({});
    await submitFeeAfter(async () => {}, submit, { waitMs: 0 });
    expect(submit).toHaveBeenCalledTimes(2);
    const never = vi.fn().mockRejectedValue(new Error("no"));
    await expect(submitFeeAfter(async () => {}, never, { tries: 3, waitMs: 0 })).rejects.toThrow(
      "no",
    );
    expect(never).toHaveBeenCalledTimes(3);
  });

  it("takes no fee when the send never landed", async () => {
    const submit = vi.fn();
    const failed = async () => {
      throw new Error("failed");
    };
    await expect(submitFeeAfter(failed, submit)).rejects.toThrow("failed");
    expect(submit).not.toHaveBeenCalled();
  });
});
