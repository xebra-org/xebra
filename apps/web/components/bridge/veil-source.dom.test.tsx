import { cleanup, render } from "@testing-library/react";
import { createElement as h } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { VeilSource } from "./veil-source";

/** What an English reader sees, pinned so that moving strings into messages cannot change a word. */

const props = {
  wallet: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWXYZ",
  onSourceChange: () => {},
  address: "",
  onAddressChange: () => {},
  problem: null,
  holds: null,
  checking: false,
};

describe("VeilSource in English", () => {
  afterEach(cleanup);

  it.each([
    ["wallet balance", { source: "wallet" as const }],
    ["spending, empty", { source: "spending" as const }],
    ["spending, checking", { source: "spending" as const, checking: true }],
    ["spending, read", { source: "spending" as const, holds: "12.5" }],
  ])("%s", (_, extra) => {
    const { container } = render(h(VeilSource, { ...props, ...extra }));
    const placeholder = container.querySelector("input[id]")?.getAttribute("placeholder");
    expect([container.textContent, placeholder]).toMatchSnapshot();
  });
});
