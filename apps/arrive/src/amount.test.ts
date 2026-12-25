import { expect, it } from "vitest";
import { exact, parseUsdc, shown } from "./amount.js";

it.each([
  [19_898_000n, 7, "1.9898"],
  [20_000_000n, 7, "2"],
  [19_999_999n, 7, "1.9999"], // cut, not rounded up
  [1n, 7, "0"],
  [760_700n, 6, "0.7607"],
  [10_000_000_000_000_000_001n, 7, "1000000000000"],
])("shows %s with %i decimals as %s", (value, decimals, text) => {
  expect(shown(value, decimals)).toBe(text);
});

it("keeps every digit for a machine", () => {
  expect(exact(1n, 7)).toBe("0.0000001");
  expect(exact(100_000_000n, 6)).toBe("100");
});

it.each([
  ["1", 1_000_000n],
  [" 2.5 ", 2_500_000n],
  ["100", 100_000_000n],
  ["100.000001", null],
  ["0.999999", null],
  ["1.0000001", null], // would have to be rounded
  ["1,5", null],
  ["1e2", null],
  ["-1", null],
  ["", null],
])("reads %j as %s", (text, units) => {
  expect(parseUsdc(text)).toBe(units);
});
