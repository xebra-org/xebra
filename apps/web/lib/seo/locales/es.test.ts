import { describe, expect, it } from "vitest";
import { FEES } from "../facts";
import { ES_SEO_LOCALE, esFaq, esPages } from "./es";

describe("es SEO docs and templates", () => {
  it("provides Spanish FAQ, fees, how-it-works, security, route and hub templates with live FEES", () => {
    expect(ES_SEO_LOCALE).toBe("es");
    expect(esFaq.length).toBeGreaterThanOrEqual(5);
    expect(esPages.fees.markdown).toContain(FEES.minFeeUsdc);
    expect(esPages.fees.markdown).toContain(FEES.stellarMaxTransferUsdc);
    expect(esPages.howItWorks.markdown).toContain("Cómo mueve Xebra USDC");
    expect(esPages.security.markdown).toContain(FEES.arcMaxTransferUsdc);
    expect(esPages.routeTemplate.title("Stellar", "Solana")).toBe(
      "Enviar USDC de Stellar a Solana",
    );
    expect(esPages.hubTemplate.heading("Stellar")).toBe("Rutas de USDC para Stellar");
  });
});
