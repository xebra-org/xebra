import { act, cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReceiptView } from "./[tx]/receipt-view";
import Page from "./page";

/** What an English reader sees, pinned so that moving strings into messages cannot change a word. */

const circle = vi.hoisted(() => ({ view: { status: "unknown" } as unknown }));
const record = vi.hoisted(() => ({ raw: null as unknown }));

vi.mock("next/navigation", () => ({ usePathname: () => "/transfers", redirect: vi.fn() }));
vi.mock("../../lib/circle-status", () => ({ getDelivery: async () => circle.view }));
vi.mock("../../lib/server/transfers-store", () => ({ readRecordJson: async () => record.raw }));
vi.mock("./sources-off", () => ({ sourcesOff: () => new Set() }));
vi.mock("../../components/site/site-footer", () => ({ SiteFooter: () => null }));
vi.mock("../../components/site/site-nav", () => ({ ContentHeader: () => null }));

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Each run of visible text, then the accessible names and placeholders. */
function words(root: HTMLElement): string[] {
  root.normalize();
  const out: string[] = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push(n.textContent ?? "");
  for (const el of root.querySelectorAll("[aria-label], [placeholder]")) {
    out.push(`name: ${el.getAttribute("aria-label") ?? el.getAttribute("placeholder")}`);
  }
  return out;
}

const EVM = `0x${"ab".repeat(32)}`;
const row = (id: string, source: string, proof: string, extra: object = {}) => ({
  id,
  source,
  to: "stellar",
  proof,
  sourceTx: EVM,
  sourceTxUrl: `https://example.com/${id}`,
  at: "2026-12-04T08:50:23.000Z",
  amount: 25,
  xebraFee: 0.0025,
  circleFee: null,
  claimable: true,
  ...extra,
});

async function page(raw: unknown, tx?: string) {
  record.raw = raw;
  const element = await Page({ searchParams: Promise.resolve(tx ? { tx } : {}) });
  return words(render(element).container);
}

const full = {
  updatedAt: "2026-12-14T10:00:00Z",
  transfers: [
    row("a", "monad", "contract"),
    row("b", "base", "fee-in-burn", { amount: null, xebraFee: null }),
    row("c", "base", "relayed", { deliveryTx: "96fc", deliveryTxUrl: "https://example.com/d" }),
    row("d", "base", "listed", { to: null }),
    row("e", "base", "fee", { tagged: true }),
    row("f", "base", "fee"),
  ],
};

describe("English output of /transfers", () => {
  it("record unreadable, with a hash looked up", async () => {
    expect(await page(null, "abc")).toMatchSnapshot();
  });

  it("empty record", async () => {
    expect(await page({ updatedAt: "2026-12-14T10:00:00Z", transfers: [] })).toMatchSnapshot();
  });

  it("rows, a missing hash, coverage", async () => {
    const raw = { ...full, coverage: { base: "2026-12-01T00:00:00Z" } };
    expect(await page(raw, "nope")).toMatchSnapshot();
  });

  it("contracts that counted more than is listed", async () => {
    const raw = {
      ...full,
      // One Monad row is listed out of three, and none of the one Arc transfer.
      contracts: { monad: { counted: 3 }, arc: { counted: 1 } },
    };
    expect(await page(raw)).toMatchSnapshot();
  });
});

const view = (props: { delivered?: boolean; domain?: number | null }) =>
  createElement(ReceiptView, {
    transfer: {
      source: "base",
      to: "stellar",
      sourceTx: EVM,
      sourceTxUrl: "https://example.com/s",
      deliveryTxUrl: props.delivered ? "https://example.com/d" : null,
    },
    figures: { sent: "25.00 USDC", fees: "0.0025 USDC", arrival: null, date: "4 Dec 2026" },
    domain: props.domain === undefined ? 6 : props.domain,
    finish: "/claim?tx=x",
    shareUrl: "https://example.com/r",
  });

async function receipt(props: { delivered?: boolean; domain?: number | null }, answer?: string) {
  circle.view = answer ? { status: "known", state: answer } : { status: "unknown" };
  const { container } = render(view(props));
  await act(async () => {});
  return words(container);
}

it("a receipt for another coin names that coin and shows its logo", () => {
  const { container } = render(
    createElement(ReceiptView, {
      transfer: {
        source: "stellar",
        to: "monad",
        sourceTx: EVM,
        sourceTxUrl: "https://example.com/s",
        deliveryTxUrl: "https://example.com/d",
        coin: "USDT0",
      },
      figures: { sent: "1.48985 USDT0", fees: null, arrival: null, date: "24 Dec 2026" },
      domain: null,
      finish: null,
      shareUrl: "https://example.com/r",
    }),
  );
  expect(container.querySelector(".got b")?.textContent).toBe("1.48985 USDT0");
  expect(container.querySelector(".got img")?.getAttribute("src")).toBe("/tokens/usdt0.svg");
});

describe("English output of a receipt", () => {
  it.each([
    ["arrived", { delivered: true }, undefined],
    ["moving", {}, "waiting"],
    ["finish", {}, "failed"],
    ["signed", {}, "claimable"],
    ["unknown", {}, undefined],
    ["cannot ask", { domain: null }, undefined],
  ])("%s", async (_name, props, answer) => {
    expect(await receipt(props, answer)).toMatchSnapshot();
  });
});
