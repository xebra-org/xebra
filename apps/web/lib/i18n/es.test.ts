import { describe, expect, it } from "vitest";
import { ES_LOCALE, esErrors, esSendFlow } from "./es";

describe("es send flow and error translations", () => {
  it("defines all send-flow keys with non-empty Spanish strings", () => {
    expect(ES_LOCALE).toBe("es");
    expect(esSendFlow.steps).toHaveLength(4);
    for (const [key, value] of Object.entries(esSendFlow)) {
      if (Array.isArray(value)) {
        for (const step of value) expect(step.trim().length, key).toBeGreaterThan(0);
      } else {
        expect(value.trim().length, key).toBeGreaterThan(0);
      }
    }
  });

  it("keeps primary action button labels concise for 390 px viewports", () => {
    for (const label of [
      esSendFlow.max,
      esSendFlow.review,
      esSendFlow.send,
      esSendFlow.back,
      esSendFlow.cancel,
      esSendFlow.copy,
      esSendFlow.share,
    ]) {
      expect(label.length).toBeLessThanOrEqual(16);
    }
  });

  it("defines all API and wallet error keys", () => {
    expect(Object.keys(esErrors).length).toBeGreaterThanOrEqual(15);
    for (const [key, value] of Object.entries(esErrors)) {
      expect(value.trim().length, key).toBeGreaterThan(0);
    }
  });
});
