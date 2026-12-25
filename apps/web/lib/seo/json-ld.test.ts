import { describe, expect, it } from "vitest";
import { articleLd, faqLd } from "./json-ld";

describe("JSON-LD inLanguage", () => {
  it("sets inLanguage to the page locale on TechArticle and FAQPage", () => {
    const art = articleLd(
      { path: "/fees", title: "Comisiones", description: "Costos" },
      "2026-12-24",
      "es",
    );
    expect(art.inLanguage).toBe("es");
    expect(art.url).toBe("https://xebra.exchange/es/fees");

    const faq = faqLd([{ q: "¿Pregunta?", a: "Respuesta." }], "es");
    expect(faq.inLanguage).toBe("es");
    expect(faqLd([]).inLanguage).toBe("en");
  });
});
