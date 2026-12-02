import { describe, expect, it } from "vitest";
import { linkFields } from "./link-prefill";

const OFFERED = ["stellar", "arc", "base"] as const;

describe("linkFields", () => {
  it("fills everything when the form offers the destination the link named", () => {
    expect(
      linkFields({ from: "solana", to: "base", amount: "5", recipient: "0xabc" }, OFFERED),
    ).toEqual({ to: "base", amount: "5", recipient: "0xabc" });
  });

  it("fills nothing when the form does not offer that destination", () => {
    // The amount and recipient were written for Monad, not for whatever the form opens on.
    expect(
      linkFields({ from: "solana", to: "monad", amount: "5", recipient: "0xabc" }, OFFERED),
    ).toEqual({});
  });

  it("leaves the form's destination alone when the link named none", () => {
    expect(linkFields({ amount: "5", recipient: "0xabc" }, OFFERED)).toEqual({
      amount: "5",
      recipient: "0xabc",
    });
    expect(linkFields({ from: "solana", to: "base" }, OFFERED)).toEqual({ to: "base" });
  });
});
