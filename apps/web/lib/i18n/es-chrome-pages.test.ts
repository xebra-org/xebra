import { describe, expect, it } from "vitest";
import { en } from "./messages/en";
import { es } from "./messages/es";

const CHROME_AND_PAGE_PREFIXES = [
  "layout.",
  "nav.",
  "menu.",
  "theme.",
  "topBar.",
  "footer.",
  "walletModal.",
  "claim.",
  "recover.",
  "transfers.",
  "receipt.",
];

describe("Spanish (es) site chrome, /claim, /recover, /transfers, and wallet modal keys", () => {
  const keys = (Object.keys(en) as Array<keyof typeof en>).filter((k) =>
    CHROME_AND_PAGE_PREFIXES.some((p) => k.startsWith(p)),
  );

  it("translates every chrome, wallet modal, /claim, /recover, and /transfers key", () => {
    expect(keys.length).toBeGreaterThan(80);
    for (const k of keys) {
      expect(es[k]?.trim().length, k).toBeGreaterThan(0);
    }
  });

  it("keeps nav, menu, and wallet modal action labels concise for 390 px viewports", () => {
    const compactKeys = [
      "nav.howItWorks",
      "nav.fees",
      "nav.security",
      "nav.transfers",
      "nav.claim",
      "nav.docs",
      "nav.send",
      "menu.open",
      "menu.close",
      "topBar.connect",
      "walletModal.close",
      "walletModal.disconnect",
      "walletModal.cancel",
      "recover.submit",
    ] as const;
    for (const k of compactKeys) {
      expect(es[k].length, `${k}: ${es[k]}`).toBeLessThanOrEqual(24);
    }
  });
});
