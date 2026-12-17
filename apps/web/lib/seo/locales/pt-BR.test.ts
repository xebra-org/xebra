import { describe, expect, it } from "vitest";
import { PT_BR_LOCALE, ptBrFaq, ptBrPages } from "./pt-BR";

describe("pt-BR SEO docs and templates", () => {
  it("provides Brazilian Portuguese FAQ, fees, how-it-works, security, route and hub templates", () => {
    expect(PT_BR_LOCALE).toBe("pt-BR");
    expect(ptBrFaq.length).toBeGreaterThanOrEqual(5);
    expect(ptBrPages.fees.markdown).toContain("Taxas para transferir USDC");
    expect(ptBrPages.howItWorks.markdown).toContain("Como a Xebra move USDC");
    expect(ptBrPages.security.markdown).toContain("Segurança, contratos e custódia");
    expect(ptBrPages.routeTemplate.title("Stellar", "Solana")).toBe(
      "Enviar USDC de Stellar para Solana",
    );
    expect(ptBrPages.hubTemplate.heading("Stellar")).toBe("Rotas de USDC para Stellar");
  });
});
