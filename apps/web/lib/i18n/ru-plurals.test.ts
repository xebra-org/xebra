import { describe, expect, it } from "vitest";
import { pluralKey, t } from "./index";
import { ru } from "./messages/ru";

describe("Russian (ru) pluralization across all plural key triples", () => {
  const triples = [
    ["transfers.count.transferOne", "transfers.count.transferFew", "transfers.count.transferMany"],
    ["transfers.count.chainOne", "transfers.count.chainFew", "transfers.count.chainMany"],
    ["transfers.counted.listedOne", "transfers.counted.listedFew", "transfers.counted.listedMany"],
    ["transfers.counted.otherOne", "transfers.counted.otherFew", "transfers.counted.otherMany"],
  ] as const;

  it.each(triples)("selects one/few/many via Intl.PluralRules for %s", (one, few, many) => {
    for (const n of [1, 21, 101]) {
      expect(pluralKey(n, one, few, many, "ru")).toBe(one);
    }
    for (const n of [2, 3, 4, 22, 24, 102]) {
      expect(pluralKey(n, one, few, many, "ru")).toBe(few);
    }
    for (const n of [0, 5, 11, 12, 14, 20, 25, 111]) {
      expect(pluralKey(n, one, few, many, "ru")).toBe(many);
    }
  });

  it("formats Russian chain counts accurately", () => {
    const chainCount = (n: number) =>
      t(
        pluralKey(
          n,
          "transfers.count.chainOne",
          "transfers.count.chainFew",
          "transfers.count.chainMany",
          "ru",
        ),
        "ru",
        { count: String(n) },
      );
    expect(chainCount(1)).toBe("1 сеть");
    expect(chainCount(2)).toBe("2 сети");
    expect(chainCount(5)).toBe("5 сетей");
    expect(chainCount(11)).toBe("11 сетей");
    expect(chainCount(21)).toBe("21 сеть");
  });

  it("keeps distinct Russian inflection for one, few, and many on inflecting plural triples", () => {
    const inflecting = [
      [
        "transfers.count.transferOne",
        "transfers.count.transferFew",
        "transfers.count.transferMany",
      ],
      ["transfers.count.chainOne", "transfers.count.chainFew", "transfers.count.chainMany"],
      ["transfers.counted.otherOne", "transfers.counted.otherFew", "transfers.counted.otherMany"],
    ] as const;
    for (const [one, few, many] of inflecting) {
      expect(ru[one]).not.toBe(ru[many]);
      expect(ru[few]).not.toBe(ru[many]);
    }
  });
});
