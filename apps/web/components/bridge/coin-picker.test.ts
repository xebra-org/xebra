import { describe, expect, it } from "vitest";
import { visibleCoins } from "./send-ui";

describe("visibleCoins", () => {
  it("falls back to the current coin when no route coin list is supplied", () => {
    expect(visibleCoins(undefined, "USDC")).toEqual(["USDC"]);
    expect(visibleCoins([], "USDC")).toEqual(["USDC"]);
  });

  it("returns only the coins supported by the route, deduplicated", () => {
    expect(visibleCoins(["USDC", "USDT0", "USDC"], "USDC")).toEqual(["USDC", "USDT0"]);
    expect(visibleCoins(["USDT0"], "USDT0")).toEqual(["USDT0"]);
  });
});
