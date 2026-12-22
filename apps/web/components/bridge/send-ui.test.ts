import { describe, expect, it } from "vitest";
import { LAYERZERO_MOVING_STEPS, layerZeroMovingCopy, layerZeroWindow } from "./send-ui";

const TOLD = (c: ReturnType<typeof layerZeroMovingCopy>) =>
  [...c.steps, c.nowLine, c.stuck].join(" ");

describe("how long a LayerZero send takes, in words", () => {
  it("says about half an hour out of Stellar, whatever the destination", () => {
    for (const to of ["ethereum", "arbitrum", "polygon", "ink"]) {
      expect(layerZeroWindow("stellar", to)).toBe("about half an hour");
    }
  });

  it("uses what was measured into Stellar, chain by chain", () => {
    expect(layerZeroWindow("polygon", "stellar")).toBe("about 2 minutes");
    expect(layerZeroWindow("ethereum", "stellar")).toBe("about 20 minutes");
    expect(layerZeroWindow("ink", "stellar")).toBe("about 50 minutes");
  });

  it("does not make up a figure for a chain nobody measured", () => {
    expect(layerZeroWindow("morph", "stellar")).toBe("up to an hour");
  });
});

describe("layerZeroMovingCopy", () => {
  it("names the four steps without Circle", () => {
    const c = layerZeroMovingCopy({ done: 2 });
    expect(c.steps).toEqual(LAYERZERO_MOVING_STEPS);
    expect(TOLD(c)).not.toMatch(/circle|attest/i);
  });

  it("puts the usual time in the lines where it is still on the way, and not once it has arrived", () => {
    for (const done of [1, 2] as const) {
      expect(layerZeroMovingCopy({ done, takes: "about 20 minutes" }).nowLine).toContain(
        "about 20 minutes",
      );
    }
    expect(layerZeroMovingCopy({ done: 4, takes: "about 20 minutes" }).nowLine).toBe(
      "It has arrived.",
    );
  });

  it("is in plain words: no jargon, no console, and the stuck text says the coins are safe and who can retry", () => {
    for (const done of [0, 1, 2, 3, 4] as const) {
      const c = layerZeroMovingCopy({ done, scanUrl: "https://layerzeroscan.com/tx/0xabc" });
      expect(TOLD(c)).not.toMatch(/\b(dvn|executor|gas|oft|console)\b/i);
    }
    const stuck = layerZeroMovingCopy({
      done: 2,
      scanUrl: "https://layerzeroscan.com/tx/0xabc",
    }).stuck;
    expect(stuck).toMatch(/not lost/i);
    expect(stuck).toContain("https://layerzeroscan.com/tx/0xabc");
    expect(stuck).toMatch(/receiver or anyone/i);
  });
});
