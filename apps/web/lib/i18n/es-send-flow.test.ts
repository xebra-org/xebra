import { describe, expect, it } from "vitest";
import { en } from "./messages/en";
import { es } from "./messages/es";

const SEND_AND_ERROR_PREFIXES = [
  "send.",
  "amount.",
  "bridge.",
  "form.",
  "review.",
  "moving.",
  "pass.",
  "stellar.",
  "evm.",
  "err.",
  "error.",
  "userError.",
  "walletError.",
];

describe("Spanish (es) send flow and error keys", () => {
  const keys = (Object.keys(en) as Array<keyof typeof en>).filter((k) =>
    SEND_AND_ERROR_PREFIXES.some((p) => k.startsWith(p)),
  );

  it("translates every send-flow and error key in the catalog", () => {
    expect(keys.length).toBeGreaterThan(20);
    for (const k of keys) {
      expect(es[k]?.trim().length, k).toBeGreaterThan(0);
    }
  });

  it("keeps compact send-flow button labels within 390 px mobile width budgets", () => {
    const compactKeys = ["send.youSend", "send.max", "error.retry", "error.findTransfer"] as const;
    for (const k of compactKeys) {
      expect(es[k].length, `${k}: ${es[k]}`).toBeLessThanOrEqual(24);
    }
  });
});
