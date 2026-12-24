import { describe, expect, it } from "vitest";
import { coinsFor, isCoinPair, isOftCoin, movingStep, scanUrl, weiToHex } from "./coin-send";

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
    expect(["USDT0", "PYUSD", "USDe"].every(isOftCoin)).toBe(true);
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
