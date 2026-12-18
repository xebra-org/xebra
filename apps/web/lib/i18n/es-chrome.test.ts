import { describe, expect, it } from "vitest";
import { esChrome } from "./es-chrome";

describe("esChrome translations", () => {
  it("covers site chrome, wallet modal, /claim, /recover, and /transfers with non-empty strings", () => {
    expect(esChrome.skipToContent).toBe("Ir al contenido");
    for (const section of [
      esChrome.nav,
      esChrome.footer,
      esChrome.walletModal,
      esChrome.claim,
      esChrome.recover,
      esChrome.transfers,
    ]) {
      for (const [k, v] of Object.entries(section)) {
        expect(v.trim().length, k).toBeGreaterThan(0);
      }
    }
  });

  it("keeps nav and modal button labels concise for 390 px viewports", () => {
    for (const label of [
      ...Object.values(esChrome.nav),
      esChrome.walletModal.disconnect,
      esChrome.walletModal.close,
      esChrome.claim.checkButton,
      esChrome.transfers.showMore,
    ]) {
      expect(label.length).toBeLessThanOrEqual(16);
    }
  });
});
