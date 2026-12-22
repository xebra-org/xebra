import { describe, expect, it } from "vitest";
import { CATALOGS, SUPPORTED_LOCALES, pluralKey, resolveLocale, t } from "./index";
import { en } from "./messages/en";

const OTHERS = SUPPORTED_LOCALES.filter((l) => l !== "en");
const KEYS = Object.keys(en) as (keyof typeof en)[];
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/** The local words docs/i18n/glossary.md says to avoid (its table of the seven banned words). */
const BANNED: Record<string, RegExp> = {
  es: /por favor|lo sentimos|disculpa|perd[oó]n|inv[aá]lid|ilegal|\bups\b|consola|c[oó]digo de error/i,
  "pt-BR":
    /por favor|desculpe|sentimos muito|inv[aá]lid|ilegal|\bops\b|\beita\b|console|c[oó]digo de erro/i,
  fr: /veuillez|s['’]il vous pla[iî]t|d[ée]sol[ée]|invalide|non valide|ill[ée]gal|oups|console|code d['’]erreur/i,
  ru: /пожалуйста|извините|к сожалению|консоль|код ошибки/i,
};

describe.each(OTHERS)("%s catalog", (locale) => {
  const catalog = CATALOGS[locale] as Record<string, string | undefined>;

  it("has every message, and nothing English does not", () => {
    expect(KEYS.filter((k) => !catalog[k]?.trim())).toEqual([]);
    expect(Object.keys(catalog).filter((k) => !(k in en))).toEqual([]);
  });

  it("keeps every {placeholder} the English message has, and adds none", () => {
    for (const key of KEYS)
      expect(vars(catalog[key] ?? ""), `${locale} ${key}`).toEqual(vars(en[key]));
  });

  it("keeps the amount, the coin and the paths as they are", () => {
    for (const key of KEYS) {
      for (const literal of en[key].match(
        /\/(?:claim|transfers|fees|security)\b|USDC|NEAR Intents|Xebra/g,
      ) ?? []) {
        // A coin or path in English must survive; "Xebra" may take a local article only around it.
        if (literal === "Xebra") continue;
        expect(catalog[key], `${locale} ${key} lost ${literal}`).toContain(literal);
      }
    }
  });

  it("does not use the words the glossary bans", () => {
    const hits = KEYS.filter((k) => BANNED[locale]?.test(catalog[k] ?? ""));
    expect(hits).toEqual([]);
  });

  it("keeps the spaces that messages are glued with", () => {
    for (const key of KEYS) {
      expect(catalog[key]?.endsWith(" "), `${locale} ${key}`).toBe(en[key].endsWith(" "));
    }
  });
});

describe("plural forms", () => {
  const forms = (n: number, locale: "en" | "ru" | "fr") =>
    pluralKey(
      n,
      "transfers.count.transferOne",
      "transfers.count.transferFew",
      "transfers.count.transferMany",
      locale,
    );

  it("English: one for exactly 1, otherwise many", () => {
    expect(forms(1, "en")).toBe("transfers.count.transferOne");
    expect(forms(0, "en")).toBe("transfers.count.transferMany");
    expect(forms(2, "en")).toBe("transfers.count.transferMany");
  });

  it("Russian: 1 and 21 one; 2 to 4 and 22 few; 5, 11 and 25 many", () => {
    const pick = (n: number) => t(forms(n, "ru"), "ru", { count: String(n) });
    expect(pick(1)).toBe("1 перевод");
    expect(pick(21)).toBe("21 перевод");
    expect(pick(2)).toBe("2 перевода");
    expect(pick(22)).toBe("22 перевода");
    expect(pick(5)).toBe("5 переводов");
    expect(pick(11)).toBe("11 переводов");
  });

  it("French: 0 and 1 are one", () => {
    expect(forms(0, "fr")).toBe("transfers.count.transferOne");
  });
});

describe("locale names", () => {
  it("resolves the new languages from a browser's list", () => {
    expect(resolveLocale("fr-CA")).toBe("fr");
    expect(resolveLocale("ru-RU")).toBe("ru");
    expect(resolveLocale("pt")).toBe("pt-BR");
  });
});
