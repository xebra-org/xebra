import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { articleLd } from "../json-ld";
import { esFaq, esPages } from "./es";
import { guideUrl } from "./guides";
import { ptBrFaq, ptBrPages } from "./pt-BR";

const docsGuide = (file: string) =>
  fileURLToPath(new URL(`../../../../docs/content/docs/guides/${file}`, import.meta.url));

describe("links from the translated pages to the translated guides", () => {
  it("points at the docs site's own language copy", () => {
    expect(guideUrl("es", "claim-a-stuck-transfer")).toBe(
      "https://docs.xebra.exchange/es/docs/guides/claim-a-stuck-transfer",
    );
    expect(guideUrl("pt", "my-transfer-is-stuck")).toBe(
      "https://docs.xebra.exchange/pt/docs/guides/my-transfer-is-stuck",
    );
  });

  it("only links to guides that exist in that language", () => {
    for (const [lang, page] of [
      ["es", "my-transfer-is-stuck"],
      ["es", "claim-a-stuck-transfer"],
      ["pt", "my-transfer-is-stuck"],
      ["pt", "claim-a-stuck-transfer"],
    ] as const) {
      expect(existsSync(docsGuide(`${page}.${lang}.mdx`)), `${page}.${lang}.mdx`).toBe(true);
    }
  });

  it("Spanish pages link the Spanish guides, never the English ones", () => {
    const text = [...esFaq.map((f) => f.a), esPages.howItWorks.markdown].join("\n");
    expect(text).toContain("/es/docs/guides/my-transfer-is-stuck");
    expect(text).toContain("/es/docs/guides/claim-a-stuck-transfer");
    expect(text).not.toMatch(/docs\.xebra\.exchange\/docs\/guides/);
  });

  it("Portuguese pages link the Portuguese guides, never the English ones", () => {
    const text = [...ptBrFaq.map((f) => f.a), ptBrPages.howItWorks.markdown].join("\n");
    expect(text).toContain("/pt/docs/guides/my-transfer-is-stuck");
    expect(text).toContain("/pt/docs/guides/claim-a-stuck-transfer");
    expect(text).not.toMatch(/docs\.xebra\.exchange\/docs\/guides/);
  });
});

describe("an article's language in structured data", () => {
  const doc = { path: "/fees", title: "Comisiones", description: "Lo que cuesta" };

  it("says English for the English page, as before", () => {
    const ld = articleLd(doc, "2026-12-10");
    expect(ld.inLanguage).toBe("en");
    expect(ld.url).toBe("https://xebra.exchange/fees");
  });

  it("follows a translated page, and points at its own address", () => {
    const ld = articleLd(doc, "2026-12-10", "pt-BR");
    expect(ld.inLanguage).toBe("pt-BR");
    expect(ld.url).toBe("https://xebra.exchange/pt-BR/fees");
    expect(ld.mainEntityOfPage).toBe("https://xebra.exchange/pt-BR/fees");
  });
});
