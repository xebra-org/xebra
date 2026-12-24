import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { type ReactNode, createElement as h } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { remember, writeBeneficiaries } from "../../lib/beneficiaries";
import { MY_TRANSFERS_KEY } from "../../lib/my-transfers";
import { MyTransfers } from "./my-transfers";
import {
  NewAddressNote,
  SaveReceiver,
  SavedChips,
  SendHold,
  SolanaReceiveLine,
  StellarMemo,
  SwitchChain,
} from "./send-receiver";
import { SendTiles } from "./send-tiles";
import {
  AddressField,
  AmountField,
  DonePass,
  MovingScreen,
  ReviewScreen,
  SHARE_NAME,
  SHARE_NOTE,
  SendBody,
  SendCta,
  TheyGet,
  cameraErrorMessage,
  shareButton,
} from "./send-ui";
import { StellarReceiveLine } from "./stellar-receive-check";

/** What an English reader sees, pinned so that moving strings into messages cannot change a word. */

const G = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";
const EVM = "0x1111111111111111111111111111111111111111";
const nothing = () => {};

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const saveName = (family: "stellar" | "evm", address: string, name: string) =>
  writeBeneficiaries(remember([], { family, address, name, now: 1 }));

/** Each run of visible text, then accessible names, placeholders and tooltips. */
function words(root: HTMLElement): string[] {
  root.normalize();
  const out: string[] = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push(n.textContent ?? "");
  for (const el of root.querySelectorAll("[aria-label], [placeholder], [title]")) {
    for (const a of ["aria-label", "placeholder", "title"]) {
      const value = el.getAttribute(a);
      if (value) out.push(`${a}: ${value}`);
    }
  }
  return out;
}
const see = (node: ReactNode) => words(render(node as never).container);
const button = (root: ParentNode, text: string) =>
  [...root.querySelectorAll("button")].find((b) => b.textContent === text) as HTMLButtonElement;

describe("English output of the send card: parts", () => {
  it("amount, address, they get, pay button", () => {
    saveName("stellar", G, "Kofi");
    expect(
      see(
        h(SendBody, {
          // biome-ignore lint/correctness/noChildrenProp: these components require children in props
          children: [
            h(AmountField, {
              key: 1,
              id: "a",
              value: "5",
              onChange: nothing,
              balance: { text: "42.50", onMax: nothing },
            }),
            h(AddressField, {
              key: 2,
              id: "b",
              label: "Receiver",
              value: G,
              onChange: nothing,
              receiver: { to: "stellar", from: "base", ok: true },
            }),
            h(TheyGet, { key: 3, value: null }),
            // biome-ignore lint/correctness/noChildrenProp: these components require children in props
            h(SendCta, { key: 4, children: "Next" }),
          ],
        }),
      ),
    ).toMatchSnapshot();
  });

  it("share words and camera errors", () => {
    expect([
      SHARE_NOTE,
      SHARE_NAME,
      shareButton(null),
      shareButton("copied"),
      shareButton("failed"),
      ...["NotAllowedError", "NotFoundError", "NotReadableError", "Other"].map((name) =>
        cameraErrorMessage(Object.assign(new Error("x"), { name })),
      ),
    ]).toMatchSnapshot();
  });

  it("review: new, saved, sent before", async () => {
    const review = (address: string, extra: object = {}) =>
      h(ReviewScreen, {
        from: "base",
        to: "stellar",
        address,
        rows: [],
        receive: { amount: "9.98" },
        payLabel: "Pay",
        onPay: nothing,
        onBack: nothing,
        checks: ["Address is valid."],
        ...extra,
      });
    expect(see(review(G))).toMatchSnapshot();
    cleanup();
    saveName("stellar", G, "Kofi");
    expect(see(review(G, { receive: { amount: null } }))).toMatchSnapshot();
    cleanup();
    writeBeneficiaries(remember([], { family: "stellar", address: G, now: 1 }));
    expect(see(review(G))).toMatchSnapshot();
  });

  it("copy button says what happened", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValueOnce(new Error("no")) },
    });
    const { container } = render(
      h(ReviewScreen, {
        from: "base",
        to: "stellar",
        address: G,
        rows: [],
        receive: { amount: "1" },
        payLabel: "Pay",
        onPay: nothing,
      }),
    );
    const copy = button(container, "Copy");
    await act(async () => {
      fireEvent.click(copy);
    });
    expect(copy.textContent).toBe("Could not copy");
    await act(async () => {
      fireEvent.click(copy);
    });
    expect(copy.textContent).toBe("Copied");
  });

  it("on the way", () => {
    expect(see(h(MovingScreen, { done: 1, nowLine: "now", stuck: "wait" }))).toMatchSnapshot();
  });

  it("done pass", () => {
    const pass = (extra: object) =>
      h(DonePass, {
        from: "base",
        to: "stellar",
        address: G,
        got: { amount: "9.98" },
        date: "4 Dec",
        onAgain: nothing,
        share: { text: "x" },
        ...extra,
      });
    expect(see(pass({}))).toMatchSnapshot();
    cleanup();
    saveName("stellar", G, "Kofi");
    expect(see(pass({}))).toMatchSnapshot();
    cleanup();
    expect(see(pass({ got: { label: "They get about", amount: "1" } }))).toMatchSnapshot();
    cleanup();
    expect(see(pass({ to: "", address: "" }))).toMatchSnapshot();
  });
});

describe("English output of the send card: receiver", () => {
  it("saved names and the edit sheet", async () => {
    saveName("stellar", G, "Kofi");
    const { container } = render(h(SavedChips, { to: "stellar", value: "", onPick: nothing }));
    expect(words(container)).toMatchSnapshot();
    await act(async () => {
      fireEvent.click(button(container, "Remove"));
    });
    expect(words(container)).toMatchSnapshot();
  });

  it("switching chain, new address, save receiver", async () => {
    const mismatch = { text: "x", choices: ["solana"], group: false };
    expect(
      see([
        h(SwitchChain, { key: 1, address: "x", mismatch, onSwitch: nothing }),
        h(SwitchChain, {
          key: 2,
          address: "x",
          mismatch: { ...mismatch, choices: ["base", "arbitrum"], group: true },
          onSwitch: nothing,
        }),
        h(NewAddressNote, { key: 3 }),
      ]),
    ).toMatchSnapshot();
    cleanup();

    const { container } = render(h(SaveReceiver, { to: "base", address: EVM }));
    expect(words(container)).toMatchSnapshot();
    fireEvent.change(container.querySelector("input") as HTMLInputElement, {
      target: { value: "Ama" },
    });
    await act(async () => {
      fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    });
    expect(words(container)).toMatchSnapshot();
  });

  it("memo and Solana check", () => {
    const { container } = render(
      h(SendHold.Provider, {
        value: nothing,
        // biome-ignore lint/correctness/noChildrenProp: these components require children in props
        children: h(StellarMemo, { address: G, onChange: nothing }),
      }),
    );
    expect(words(container)).toMatchSnapshot();
    fireEvent.click(container.querySelector("button") as HTMLButtonElement);
    expect(words(container)).toMatchSnapshot();
    cleanup();
    for (const recipient of [
      null,
      { status: "exists" as const },
      { status: "missing" as const },
      { status: "unknown" as const, reason: "timeout" },
      { status: "unknown" as const },
    ]) {
      expect(
        see(h(SolanaReceiveLine, { resolving: false, recipient, valid: true })),
      ).toMatchSnapshot();
      cleanup();
    }
  });

  it("Stellar receive check", () => {
    for (const check of [
      { state: "checking" as const },
      { state: "unknown" as const },
      {
        state: "done" as const,
        verdict: { ok: false as const, kind: "no-trustline", message: "m" } as never,
      },
    ]) {
      expect(see(h(StellarReceiveLine, { check }))).toMatchSnapshot();
      cleanup();
    }
  });
});

describe("English output of the send card: route and recent", () => {
  it("tiles and network list", () => {
    const map = { base: ["stellar", "solana"], stellar: ["base"] } as never;
    const { container } = render(
      h(SendTiles, {
        map,
        ends: { from: "base", to: "stellar" },
        onChange: nothing,
        balances: { base: 12 },
      }),
    );
    expect(words(container)).toMatchSnapshot();
    for (const id of ["from-tile", "to-tile"]) {
      fireEvent.click(container.querySelector(`#${id}`) as HTMLButtonElement);
      expect(words(container)).toMatchSnapshot();
    }
    fireEvent.change(container.querySelector("input") as HTMLInputElement, {
      target: { value: "zzz" },
    });
    expect(words(container)).toMatchSnapshot();
  });

  it("recent transfers: no wallet, none yet, some", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: false }));
    expect(see(h(MyTransfers, { senders: [], onConnect: nothing }))).toMatchSnapshot();
    cleanup();
    expect(see(h(MyTransfers, { senders: [EVM], onConnect: nothing }))).toMatchSnapshot();
    cleanup();
    const at = Date.now() - 3 * 60_000;
    const rows = [0, 1, 2, 3, 4].map((i) => ({
      tx: `0x${String(i).repeat(64)}`,
      from: "base",
      to: "stellar",
      sender: EVM,
      receiver: i ? G : "",
      amount: i ? "5" : null,
      at: at - i,
      arrived: i % 2 === 0,
      href: "/transfers/x",
    }));
    localStorage.setItem(MY_TRANSFERS_KEY, JSON.stringify(rows));
    expect(see(h(MyTransfers, { senders: [EVM], onConnect: nothing }))).toMatchSnapshot();
  });
});
