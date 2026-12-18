import { describe, expect, it } from "vitest";
import { RU_LOCALE, ruApp } from "./ru";

describe("ru app translations", () => {
  it("uses Intl.PluralRules('ru') for one, few, and many Russian plural forms", () => {
    expect(RU_LOCALE).toBe("ru");
    expect(ruApp.transfers.countTransfers(1)).toBe("1 перевод");
    expect(ruApp.transfers.countTransfers(2)).toBe("2 перевода");
    expect(ruApp.transfers.countTransfers(5)).toBe("5 переводов");
    expect(ruApp.transfers.countTransfers(11)).toBe("11 переводов");
    expect(ruApp.transfers.countTransfers(21)).toBe("21 перевод");
    expect(ruApp.transfers.countTransfers(22)).toBe("22 перевода");
    expect(ruApp.transfers.countTransfers(25)).toBe("25 переводов");
  });

  it("defines non-empty strings across sendFlow, errors, chrome, claim, recover, and transfers", () => {
    expect(ruApp.sendFlow.steps).toHaveLength(4);
    for (const section of [ruApp.errors, ruApp.chrome, ruApp.claim, ruApp.recover]) {
      for (const [k, v] of Object.entries(section)) {
        expect(v.trim().length, k).toBeGreaterThan(0);
      }
    }
  });
});
