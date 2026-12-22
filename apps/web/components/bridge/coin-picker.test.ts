import { describe, expect, it } from "vitest";
import { visibleCoins } from "./send-ui";

describe("visibleCoins", () => {
  it("is just the current coin when the route lists none", () => {
    expect(visibleCoins(undefined, "USDC")).toEqual(["USDC"]);
    expect(visibleCoins([], "USDC")).toEqual(["USDC"]);
  });

  it("offers only the coins the route carries, once each, in the route's order", () => {
    expect(visibleCoins(["USDC", "USDT0", "USDC", "PYUSD"], "USDC")).toEqual([
      "USDC",
      "USDT0",
      "PYUSD",
    ]);
  });

  it("never leaves the chosen coin without an option", () => {
    // Switching to a route that no longer carries it: the field keeps its value until it is changed.
    expect(visibleCoins(["USDT0"], "USDC")).toEqual(["USDC", "USDT0"]);
  });
});
