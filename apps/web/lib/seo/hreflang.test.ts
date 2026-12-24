import { describe, expect, it, vi } from "vitest";
import sitemap from "../../app/sitemap";
import { docMetadata } from "../../components/content/doc-page";
import { localizedMetadata } from "../../components/content/localized-doc-page";
import { localizedDoc, pageLocales } from "./localized";

// As if the translations had been reviewed and published; on the site the list is still empty.
vi.mock("../i18n/switch", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../i18n/switch")>()),
  PUBLISHED_CONTENT_LOCALES: ["es", "pt-BR", "fr", "ru"],
}));

// The pages' frame reads the build's environment as it loads; metadata needs none of it.
vi.mock("../env", () => ({ env: {} }));

const ROUTE = { slug: "stellar-to-solana", from: "stellar", to: "solana" } as const;

vi.mock("./live", () => {
  const docs = [
    { path: "/fees", title: "Fees", description: "d", section: "guides" },
    { path: "/claim", title: "Claim", description: "d", section: "guides" },
    {
      path: "/bridge/stellar-to-solana",
      title: "Route",
      description: "d",
      section: "routes",
      route: { slug: "stellar-to-solana", from: "stellar", to: "solana" },
    },
  ];
  return {
    getDocs: async () => docs,
    getDoc: async (path: string) => docs.find((d) => d.path === path),
  };
});

const FEES = {
  en: "/fees",
  es: "/es/fees",
  "pt-BR": "/pt-BR/fees",
  fr: "/fr/fees",
  "x-default": "/fees",
};
const absolute = (languages: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(languages).map(([l, path]) => [l, expect.stringMatching(`^https://.+${path}$`)]),
  );

describe("hreflang for translated pages", () => {
  it("lists only the languages a page is built in", () => {
    expect(pageLocales("/fees")).toEqual(["en", "es", "pt-BR", "fr"]);
    // Route pages have a Russian template too; the written pages have none.
    expect(pageLocales("/bridge/stellar-to-solana", ROUTE)).toEqual([
      "en",
      "es",
      "pt-BR",
      "fr",
      "ru",
    ]);
    expect(pageLocales("/claim")).toEqual([]);
    expect(pageLocales("/bridge/monad-to-xdc", { from: "monad", to: "xdc" })).toEqual([]);
    expect(pageLocales("/fees", undefined, [])).toEqual([]);
  });

  it("names every language on the English page and on the translated one", async () => {
    expect((await docMetadata("/fees")).alternates?.languages).toEqual(FEES);
    const es = localizedDoc("es", "fees");
    if (!es) throw new Error("no Spanish fees page");
    const meta = localizedMetadata(es, "es");
    expect(meta.alternates?.canonical).toBe("/es/fees");
    expect(meta.alternates?.languages).toEqual(FEES);
  });

  it("names none on a page without a translation", async () => {
    expect((await docMetadata("/claim")).alternates?.languages).toBeUndefined();
  });

  it("lists the alternates in the sitemap, on every language's entry", async () => {
    const entries = await sitemap();
    const at = (path: string) => entries.find((e) => new URL(e.url).pathname === path);
    for (const path of ["/fees", "/es/fees", "/fr/fees"]) {
      expect(at(path)?.alternates?.languages).toEqual(absolute(FEES));
    }
    expect(at("/es/bridge/stellar-to-solana")?.alternates?.languages).toEqual(
      at("/bridge/stellar-to-solana")?.alternates?.languages,
    );
    expect(at("/claim")?.alternates).toBeUndefined();
  });
});
