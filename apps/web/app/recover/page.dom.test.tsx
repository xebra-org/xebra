import { cleanup, render } from "@testing-library/react";
import { createElement as h } from "react";
import { afterEach, describe, expect, it } from "vitest";
import RecoverPage from "./page";

/** What an English reader sees, pinned so that moving strings into messages cannot change a word. */

describe("recover page in English", () => {
  afterEach(cleanup);

  it("reads the same before a wallet is found", () => {
    const { container } = render(h(RecoverPage));
    const placeholder = container.querySelector("textarea")?.getAttribute("placeholder");
    expect([container.textContent, placeholder]).toMatchSnapshot();
  });
});
