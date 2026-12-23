import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WalletModal } from "../components/wallet/wallet-modal";
import ErrorPage from "./error";
import GlobalError from "./global-error";
import NotFound from "./not-found";

/** What an English reader sees, pinned so that moving strings into messages cannot change a word. */

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
// The nav and footer have their own strings and their own tests.
vi.mock("../components/site/site-footer", () => ({
  SiteFooter: ({ contractLabel }: { contractLabel?: string }) =>
    createElement("footer", null, contractLabel),
}));
vi.mock("../components/site/site-nav", () => ({ ContentHeader: () => null }));

/** The visible words and the accessible names, without the markup around them. */
const words = (html: string) => [
  ...html
    .replace(/<[^>]+>/g, "\n")
    .split("\n")
    .filter(Boolean),
  ...[...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => `aria-label: ${m[1]}`),
];

const nothing = () => {};
const error = Object.assign(new Error("x"), { digest: "d" });
const entry = (key: string, installed: boolean) => ({
  key,
  family: "evm" as const,
  name: "Test wallet",
  installed,
  installUrl: "https://example.com",
  icon: "",
});

function modal(
  list: ReturnType<typeof entry>[],
  props: { pending?: string; connected?: boolean } = {},
) {
  return renderToStaticMarkup(
    createElement(WalletModal, {
      families: ["stellar", "evm"],
      entries: { stellar: list, solana: [], evm: [], sui: [], aptos: [] },
      connections: props.connected
        ? {
            stellar: {
              walletKey: "a",
              walletName: "Test wallet",
              address: "GABCDEFGHIJKLMNOP",
            } as never,
          }
        : {},
      pending: props.pending ?? null,
      error: null,
      onConnect: nothing,
      onCancel: nothing,
      onDisconnect: nothing,
      onClose: nothing,
    }),
  );
}

describe("English output", () => {
  it("not found", () => {
    expect(words(renderToStaticMarkup(createElement(NotFound)))).toMatchSnapshot();
  });

  it("error boundaries", () => {
    for (const Page of [ErrorPage, GlobalError]) {
      expect(
        words(renderToStaticMarkup(createElement(Page, { error, reset: nothing }))),
      ).toMatchSnapshot();
    }
  });

  it("wallet modal: none detected, listed, waiting, connected", () => {
    expect(words(modal([]))).toMatchSnapshot();
    expect(words(modal([entry("a", true), entry("b", false)]))).toMatchSnapshot();
    expect(words(modal([entry("a", true)], { pending: "a" }))).toMatchSnapshot();
    expect(words(modal([entry("a", true)], { connected: true }))).toMatchSnapshot();
  });
});

describe("global error", () => {
  it("still speaks when the messages cannot be looked up", async () => {
    vi.resetModules();
    vi.doMock("../lib/i18n", () => ({
      t: () => {
        throw new Error("messages failed to load");
      },
    }));
    const { default: Broken } = await import("./global-error");
    const html = renderToStaticMarkup(createElement(Broken, { error, reset: nothing }));
    expect(html).toContain("Something went wrong");
    expect(html).toContain("Find my transfer");
    vi.doUnmock("../lib/i18n");
  });
});
