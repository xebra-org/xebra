import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClaimClient } from "./claim-client";
import { EvmClaim } from "./evm-claim";
import { StellarClaim } from "./stellar-claim";
import { SuiClaim } from "./sui-claim";

/** What an English reader sees, pinned so that moving strings into messages cannot change a word. */

const wallets = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
const relay = vi.hoisted(() => ({ on: false }));

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("../../components/wallet/wallet-provider", () => ({ useWallets: () => wallets.value }));
vi.mock("../../lib/stellar-sui-relay", () => ({
  suiRelayAvailable: async () => relay.on,
  relayToSui: async () => ({ status: "unknown" }),
}));

beforeEach(() => {
  wallets.value = {
    connections: {},
    open() {},
    stellarKit: null,
    sui: null,
    syncEvmChain: async () => {},
  };
  relay.on = false;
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
  for (const el of root.querySelectorAll("[placeholder]")) {
    out.push(`placeholder: ${el.getAttribute("placeholder")}`);
  }
  return out;
}

const HEX = `0x${"ab".repeat(32)}`;
const SUI_DIGEST = "A".repeat(44);
const SOLANA_SIGNATURE = "5".repeat(88);

const inputs = (root: HTMLElement) => ({
  source: root.querySelector("#source") as HTMLSelectElement,
  tx: root.querySelector("#tx") as HTMLInputElement,
  lookUp: [...root.querySelectorAll("button")].find((b) => b.textContent === "Look up"),
});

/** Types a hash for a source and looks it up, with Circle answering `reply`. */
async function lookUp(
  root: HTMLElement,
  source: string,
  tx: string,
  reply?: { status: number; body: unknown },
) {
  if (reply) {
    vi.stubGlobal("fetch", async () => ({ status: reply.status, json: async () => reply.body }));
  }
  const { source: select, tx: input, lookUp: button } = inputs(root);
  fireEvent.change(select, { target: { value: source } });
  fireEvent.change(input, { target: { value: tx } });
  await act(async () => {
    fireEvent.click(button as HTMLButtonElement);
  });
}

describe("/claim in English", () => {
  it("the form, with the hash prompt for every kind of source", () => {
    const { container } = render(h(ClaimClient));
    const seen = [words(container)];
    for (const source of ["stellar", "8", "5", "9", "6"]) {
      fireEvent.change(inputs(container).source, { target: { value: source } });
      seen.push([inputs(container).tx.getAttribute("placeholder") ?? ""]);
    }
    expect(seen).toMatchSnapshot();
  });

  it("says what is wrong with a hash before asking Circle", async () => {
    const { container } = render(h(ClaimClient));
    const seen: string[][] = [];
    for (const [source, tx] of [
      ["8", "nope"],
      ["5", "nope"],
      ["stellar", "nope"],
      ["stellar", HEX],
      ["6", "nope"],
    ] as const) {
      await lookUp(container, source, tx);
      seen.push(words(container).filter((w) => w.startsWith("That")));
    }
    expect(seen).toMatchSnapshot();
  });

  it.each([
    ["pending", { status: 200, body: { status: "pending" } }],
    ["unknown", { status: 200, body: { status: "unknown" } }],
    ["not found", { status: 404, body: { status: "unknown" } }],
    ["Circle down", { status: 503, body: {} }],
    ["refused", { status: 400, body: {} }],
    [
      "claimable on Solana",
      {
        status: 200,
        body: {
          status: "complete",
          message: "AA",
          attestation: "BB",
          usdcMint: "M",
          sourceDomainId: 6,
          destinationDomain: 5,
        },
      },
    ],
    [
      "a destination the page cannot claim on",
      {
        status: 200,
        body: {
          status: "complete",
          message: "AA",
          attestation: "BB",
          usdcMint: "M",
          sourceDomainId: 6,
          destinationDomain: 99,
        },
      },
    ],
  ])("an answer from Circle: %s", async (_name, reply) => {
    const { container } = render(h(ClaimClient));
    await lookUp(container, "6", HEX, reply);
    expect(words(container)).toMatchSnapshot();
  });

  it("Sui and Solana hashes are accepted as they are", async () => {
    const { container } = render(h(ClaimClient));
    const reply = { status: 200, body: { status: "pending" } };
    await lookUp(container, "8", SUI_DIGEST, reply);
    await lookUp(container, "5", SOLANA_SIGNATURE, reply);
    expect(words(container).some((w) => w.startsWith("That is not"))).toBe(false);
  });
});

const EVM_TARGET = {
  name: "Base",
  explorerUrl: "https://basescan.org",
  claimCost: "about 0.0001 ETH",
  nativeCurrency: { symbol: "ETH" },
};

describe("the claim cards in English", () => {
  it("an EVM claim waiting for a wallet", () => {
    const { container } = render(
      h(EvmClaim, {
        message: "0x00",
        attestation: "0x11",
        target: EVM_TARGET as never,
        eventNonce: null,
        onReattested() {},
      }),
    );
    expect(words(container)).toMatchSnapshot();
  });

  it("a Stellar finish that has no route, and one waiting for a wallet", () => {
    const none = render(h(StellarClaim, { sourceDomain: 999, tx: HEX }));
    expect(words(none.container)).toMatchSnapshot();
    cleanup();
    const ready = render(h(StellarClaim, { sourceDomain: 6, tx: HEX }));
    expect(words(ready.container)).toMatchSnapshot();
  });

  it("a Sui claim, with and without Xebra's relay", async () => {
    const target = { recipient: `0x${"1".repeat(64)}`, receivedUsdc: "24.99" };
    const plain = render(h(SuiClaim, { message: "AA", attestation: "BB", target }));
    expect(words(plain.container)).toMatchSnapshot();
    cleanup();
    relay.on = true;
    let relayed: ReturnType<typeof render> | undefined;
    await act(async () => {
      relayed = render(
        h(SuiClaim, { message: "AA", attestation: "BB", target, stellarTx: "ab".repeat(32) }),
      );
    });
    expect(words((relayed as ReturnType<typeof render>).container)).toMatchSnapshot();
  });
});
