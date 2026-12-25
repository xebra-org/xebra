import { describe, expect, it, vi } from "vitest";
import type { Doc } from "../lib/seo/docs";
import { CONTENT_UPDATED } from "../lib/site";

const MOCK_DOCS: Doc[] = [
  {
    path: "/",
    markdownPath: "/index.md",
    title: "Home",
    description: "Home",
    section: "overview",
    markdown: "# Home",
    breadcrumb: [],
  },
  {
    path: "/fees",
    markdownPath: "/fees.md",
    title: "Fees",
    description: "Fees",
    section: "docs",
    markdown: "# Fees",
    breadcrumb: [],
  },
  {
    path: "/bridge/stellar-to-solana",
    markdownPath: "/bridge/stellar-to-solana.md",
    title: "Stellar to Solana",
    description: "Stellar to Solana",
    section: "routes",
    markdown: "# Stellar to Solana",
    breadcrumb: [],
    route: {
      slug: "stellar-to-solana",
      from: "stellar",
      to: "solana",
      via: "stellar-wrapper",
      deliveryCapUnits: 250_000,
      deliveryCapNewAccountUnits: 450_000,
    },
  },
  {
    path: "/bridge/monad-to-xdc",
    markdownPath: "/bridge/monad-to-xdc.md",
    title: "Monad to XDC",
    description: "Monad to XDC",
    section: "routes",
    markdown: "# Monad to XDC",
    breadcrumb: [],
    route: {
      slug: "monad-to-xdc",
      from: "monad",
      to: "xdc",
      via: "circle",
      deliveryCapUnits: 0,
      deliveryCapNewAccountUnits: null,
    },
  },
];

vi.mock("../lib/seo/live", () => ({
  getDocs: vi.fn(async () => MOCK_DOCS),
}));

import sitemap from "./sitemap";

describe("sitemap", () => {
  it("includes every document, route and screen, excludes receipts and /admin", async () => {
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls).toContain("https://xebra.exchange/");
    expect(urls).toContain("https://xebra.exchange/fees");
    expect(urls).toContain("https://xebra.exchange/bridge/stellar-to-solana");
    expect(urls).toContain("https://xebra.exchange/transfers");
    expect(urls).toContain("https://xebra.exchange/terms");
    expect(urls).toContain("https://xebra.exchange/privacy");

    // A pair of small EVM chains is offered like any other route
    expect(urls).toContain("https://xebra.exchange/bridge/monad-to-xdc");
    // No receipt pages and no /admin
    expect(urls.some((u) => /\/transfers\/.+/.test(u))).toBe(false);
    expect(urls.some((u) => u.includes("/admin"))).toBe(false);
  });

  it("dates the written pages, and not the transfers page, which changes with every transfer", async () => {
    const entries = await sitemap();
    const dated = (path: string) =>
      entries.find((e) => e.url === `https://xebra.exchange${path}`)?.lastModified;
    expect(dated("/fees")).toBe(CONTENT_UPDATED);
    expect(dated("/near-intents")).toBe(CONTENT_UPDATED);
    expect(dated("/transfers")).toBeUndefined();
  });
});
