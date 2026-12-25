import { describe, expect, it } from "vitest";
import { assetWording, liveCoins } from "./asset-wording";

describe("assetWording", () => {
  it("names only USDC while the coin routes are switched off", () => {
    expect(assetWording(liveCoins(undefined))).toBe("native USDC");
    expect(assetWording(liveCoins(""))).toBe("native USDC");
  });

  it("names the other coins once they are switched on", () => {
    expect(assetWording(liveCoins("1"))).toBe("native USDC, USDT0, PYUSD, USDe and sUSDe");
  });
});
