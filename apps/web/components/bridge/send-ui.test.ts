import { describe, expect, it } from "vitest";
import { LAYERZERO_MOVING_STEPS, layerZeroMovingCopy } from "./send-ui";

describe("layerZeroMovingCopy", () => {
  it("uses LayerZero step names with no Circle wording", () => {
    const copy = layerZeroMovingCopy({ done: 2, measuredWindow: "3 to 12 minutes" });
    expect(copy.steps).toEqual(LAYERZERO_MOVING_STEPS);
    expect(copy.steps.join(" ")).not.toMatch(/circle/i);
    expect(copy.steps[2]).toBe("LayerZero verifies");
  });

  it("includes the measured delivery window in in-flight nowLines", () => {
    expect(layerZeroMovingCopy({ done: 1, measuredWindow: "3 to 12 minutes" }).nowLine).toContain(
      "3 to 12 minutes",
    );
    expect(layerZeroMovingCopy({ done: 2, measuredWindow: "3 to 12 minutes" }).nowLine).toContain(
      "3 to 12 minutes",
    );
  });

  it("states who can finish a stuck delivery and where", () => {
    const url = "https://layerzeroscan.com/tx/0xabc";
    const copy = layerZeroMovingCopy({ done: 2, scanUrl: url });
    expect(copy.stuck).toContain("anyone");
    expect(copy.stuck).toContain("LayerZero Scan");
    expect(copy.stuck).toContain(url);
    expect(copy.stuck).not.toMatch(/circle/i);
  });
});
