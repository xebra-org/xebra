import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isPublished } from "../lib/i18n";

const guides = resolve(import.meta.dirname ?? __dirname, "../content/docs/guides");
const read = (file: string) => readFileSync(resolve(guides, file), "utf-8");

const PAGES = ["my-transfer-is-stuck", "claim-a-stuck-transfer"];
const LANGUAGES = ["es", "pt"];
// The words the glossary (docs/i18n/glossary.md) bans, in each language.
const BANNED: Record<string, RegExp> = {
  es: /(inválido|no válido|ilegal|¡ups|¡vaya|lo sentimos|disculpa|perdón|por favor|consola|código de error)/i,
  pt: /(inválido|ilegal|\bops\b|\beita\b|desculpe|sentimos muito|por favor|console|código de erro)/i,
};

/** The anchor of each `##` heading: its explicit `[#id]`, or the slug of its text. */
const anchors = (markdown: string) =>
  [...markdown.matchAll(/^## (.+)$/gm)].map(([, heading]) => {
    const explicit = heading?.match(/\[#([^\]]+)\]$/)?.[1];
    return (
      explicit ??
      heading
        ?.toLowerCase()
        .replace(/[^a-z0-9 -]/g, "")
        .replace(/ /g, "-")
    );
  });
const codeBlocks = (markdown: string) => markdown.match(/^```[\s\S]*?^```$/gm) ?? [];

describe.each(PAGES)("translations of %s", (name) => {
  const english = read(`${name}.mdx`);

  describe.each(LANGUAGES)("%s", (lang) => {
    const translated = read(`${name}.${lang}.mdx`);

    it("has the English page's sections, under the same anchors", () => {
      expect(anchors(translated)).toEqual(anchors(english));
    });

    it("keeps the code samples as they are", () => {
      expect(codeBlocks(translated)).toEqual(codeBlocks(english));
    });

    it("links to the translated guides, not the English ones", () => {
      for (const page of PAGES) expect(translated).not.toContain(`](/docs/guides/${page}`);
    });

    it("uses none of the banned words", () => {
      // Code identifiers such as `invalid_request` are not copy.
      const prose = translated.replace(/```[\s\S]*?```|`[^`]*`|\]\([^)]*\)/g, "");
      expect(prose).not.toMatch(BANNED[lang] as RegExp);
    });
  });
});

describe("publishing", () => {
  it("serves English only until a translation is listed", () => {
    expect(isPublished("en")).toBe(true);
    expect(isPublished("es")).toBe(false);
    expect(isPublished("es", ["es"])).toBe(true);
  });
});
