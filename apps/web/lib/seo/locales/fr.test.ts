import { describe, expect, it } from "vitest";
import { FEES } from "../facts";
import { FR_SEO_LOCALE, frFaq, frPages } from "./fr";

describe("fr SEO content pages", () => {
  it("provides French FAQ, fees, how-it-works, security, route and hub templates with live FEES", () => {
    expect(FR_SEO_LOCALE).toBe("fr");
    expect(frFaq.length).toBeGreaterThanOrEqual(4);
    expect(frPages.fees.markdown).toContain(FEES.minFeeUsdc);
    expect(frPages.fees.markdown).toContain(FEES.stellarMaxTransferUsdc);
    expect(frPages.security.markdown).toContain(FEES.arcMaxTransferUsdc);
    expect(frPages.routeTemplate.title("Stellar", "Solana")).toBe(
      "Transférer de l'USDC de Stellar vers Solana",
    );
    expect(frPages.hubTemplate.heading("Stellar")).toBe("Routes USDC pour Stellar");
  });
});
