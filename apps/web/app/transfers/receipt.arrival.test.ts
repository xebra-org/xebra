import { describe, expect, it } from "vitest";
import { arrivalOutcomeLine } from "./receipt";

describe("arrivalOutcomeLine", () => {
  it("reports 'Added to their savings' with shares when deposited", () => {
    expect(arrivalOutcomeLine({ outcome: "deposited", shares: "24.91" })).toBe(
      "Added to their savings (24.91 shares)",
    );
    expect(arrivalOutcomeLine({ outcome: "deposited" })).toBe("Added to their savings");
  });

  it("reports 'Arrived as USDC' when fallback delivered plain USDC", () => {
    expect(arrivalOutcomeLine({ outcome: "deliver-usdc" })).toBe("Arrived as USDC");
  });

  it("never infers an outcome when no arrival event is recorded", () => {
    expect(arrivalOutcomeLine(null)).toBeNull();
    expect(arrivalOutcomeLine(undefined)).toBeNull();
  });
});
