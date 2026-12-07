import { describe, expect, it } from "vitest";
import type { Doc } from "./docs";
import { docOrFail } from "./lookup";

const docs = [{ path: "/bridge/stellar-to-solana" }] as Doc[];

describe("looking a page up", () => {
  it("finds a page, whether or not the contract was read", () => {
    for (const complete of [true, false]) {
      expect(docOrFail({ docs, complete }, (d) => d.path === docs[0]?.path)).toBe(docs[0]);
    }
  });

  it("says there is no such page only when the contract was read", () => {
    expect(docOrFail({ docs, complete: true }, () => false)).toBeUndefined();
  });

  it("fails instead when it was not, so a 404 is not cached over a good page", () => {
    expect(() => docOrFail({ docs, complete: false }, () => false)).toThrow(/could not be read/);
  });
});
