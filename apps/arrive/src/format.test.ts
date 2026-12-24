import { expect, it } from "vitest";
import { amount } from "./format.js";

it.each([
  [19_898_000n, 7, "1.9898"],
  [20_000_000n, 7, "2"],
  [19_999_999n, 7, "1.9999"], // cut, not rounded up
  [1n, 7, "0"],
  [760_700n, 6, "0.7607"],
  [10_000_000_000_000_000_001n, 7, "1000000000000"],
])("shows %s with %i decimals as %s", (value, decimals, text) => {
  expect(amount(value, decimals)).toBe(text);
});
