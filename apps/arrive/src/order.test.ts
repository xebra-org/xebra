import { expect, it } from "vitest";
import { DEFAULT_ORDER, readOrder } from "./order.js";

const G = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";

it("reads a link", () => {
  expect(readOrder(`?amount=5&for=${G}`)).toEqual({ amount: 5_000_000n, beneficiary: G });
  expect(readOrder("?amount=5")).toEqual({ amount: 5_000_000n });
  expect(readOrder("")).toBe(DEFAULT_ORDER);
});

// Falling back here would send the money to the visitor's own account, or a different amount.
it.each([`?for=${G}`, "?amount=5&for=", "?amount=5&for=GABC", "?amount=x", `?amount=500&for=${G}`])(
  "refuses the broken link %s",
  (search) => {
    expect(readOrder(search)).toBeNull();
  },
);
