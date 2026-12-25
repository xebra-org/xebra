import { describe, expect, it } from "vitest";
import { fr } from "./messages/fr";

describe("fr typography", () => {
  it("uses a non-breaking space before :, ;, ?, and ! across the entire French catalog", () => {
    const violations: string[] = [];
    for (const [key, value] of Object.entries(fr)) {
      const cleaned = value.replace(/https?:\/\/\S+/g, "");
      if (/ [:;?!]/.test(cleaned)) {
        violations.push(`${key}: ${value}`);
      }
    }
    expect(violations).toEqual([]);
  });
});
