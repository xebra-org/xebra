import { describe, expect, it } from "vitest";
import { FR_LOCALE, frApp } from "./fr";

describe("fr app translations", () => {
  it("uses French non-breaking space typography before :, ?, and !", () => {
    expect(FR_LOCALE).toBe("fr");
    expect(frApp.sendFlow.newAddressCaution).toContain("\u00A0:");
    expect(frApp.claim.howHeading).toContain("\u00A0?");
    expect(frApp.errors.internal_error).toContain("\u00A0!");
  });

  it("defines non-empty strings across sendFlow, errors, chrome, claim, recover, and transfers", () => {
    expect(frApp.sendFlow.steps).toHaveLength(4);
    for (const section of [
      frApp.errors,
      frApp.chrome,
      frApp.claim,
      frApp.recover,
      frApp.transfers,
    ]) {
      for (const [k, v] of Object.entries(section)) {
        expect(v.trim().length, k).toBeGreaterThan(0);
      }
    }
  });
});
