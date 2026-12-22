import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "./site-footer";
import { ContentHeader } from "./site-nav";
import { ThemeFlip, ThemeSwitch } from "./theme-switch";
import { TopBar } from "./top-bar";

/** What an English reader sees, pinned so that moving strings into messages cannot change a word. */

/** The visible words and the accessible names, without the markup around them. */
const words = (html: string) => [
  ...html
    .replace(/<[^>]+>/g, "\n")
    .split("\n")
    .filter(Boolean),
  ...[...html.matchAll(/ (?:aria-label|title)="([^"]*)"/g)].map((m) => `name: ${m[1]}`),
];

const nothing = () => {};
const bar = (props: { connected?: boolean; walletReady: boolean }) =>
  renderToStaticMarkup(
    createElement(TopBar, {
      connections: props.connected
        ? {
            stellar: {
              family: "stellar",
              walletName: "Test wallet",
              address: "GABCDEFGHIJKLMNOP",
            } as never,
          }
        : {},
      walletReady: props.walletReady,
      network: "testnet",
      onConnect: nothing,
    }),
  );

describe("English output of the site chrome", () => {
  it("footer", () => {
    const html = renderToStaticMarkup(createElement(SiteFooter, { wrapperContractId: "C123" }));
    expect(words(html)).toMatchSnapshot();
  });

  it("written pages' header and phone menu", () => {
    const html = renderToStaticMarkup(createElement(ContentHeader, { current: "/fees" }));
    expect(words(html)).toMatchSnapshot();
  });

  it("top bar: loading, ready, connected", () => {
    expect(words(bar({ walletReady: false }))).toMatchSnapshot();
    expect(words(bar({ walletReady: true }))).toMatchSnapshot();
    expect(words(bar({ walletReady: true, connected: true }))).toMatchSnapshot();
  });

  it("theme controls", () => {
    expect(words(renderToStaticMarkup(createElement(ThemeSwitch)))).toMatchSnapshot();
    expect(words(renderToStaticMarkup(createElement(ThemeFlip)))).toMatchSnapshot();
  });
});
