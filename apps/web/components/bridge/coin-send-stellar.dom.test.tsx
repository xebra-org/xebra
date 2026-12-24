import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readMine } from "../../lib/my-transfers";
import { CoinSendPanel } from "./coin-send-panel";

// The money path from Stellar: two transactions from one account, which the network takes one at a
// time. Only the network and the wallet are replaced.
const m = vi.hoisted(() => ({
  log: [] as string[],
  land: vi.fn(),
  submit: vi.fn(),
  sign: vi.fn(),
}));
const SENDER = "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";
const step = (id: string) => ({
  id,
  tx: { kind: "stellar", xdr: id, networkPassphrase: "p" },
});

vi.mock("@stellar/stellar-sdk", async (real) => ({
  ...(await real<typeof import("@stellar/stellar-sdk")>()),
  TransactionBuilder: { fromXDR: (xdr: string) => xdr },
}));
vi.mock("@xebra/sdk", () => ({
  createXebraClient: () => ({
    quote: async () => ({
      amount: "5",
      recipientGets: "4.99",
      fees: { xebra: "0.01", total: "0.01", network: { amount: "0.17", token: "XLM" } },
    }),
    createTransfer: async () => ({ steps: [step("send"), step("fee")] }),
    getTransfer: async () => ({ state: "delivering" }),
  }),
}));
vi.mock("../../lib/env", () => ({
  env: { sorobanRpcUrl: "https://rpc.example", horizonUrl: "https://horizon.example" },
}));
vi.mock("../../lib/coin-balance", () => ({ readCoinBalance: async () => null }));
vi.mock("../../lib/cctp-bridge", () => ({
  UncertainSubmitError: class UncertainSubmitError extends Error {},
  submitSigned: m.submit,
  waitForTx: m.land,
}));
vi.mock("../wallet/wallet-provider", () => ({
  useWallets: () => ({
    connections: { stellar: { address: SENDER } },
    stellarKit: { signTransaction: m.sign },
    open: () => {},
  }),
}));

beforeEach(() => {
  m.log.length = 0;
  localStorage.clear();
  m.sign.mockImplementation(async (xdr: string) => ({ signedTxXdr: xdr }));
  m.submit.mockImplementation(async (_server: unknown, tx: string) => {
    m.log.push(`submit ${tx}`);
    return { txHash: `${tx}-hash` };
  });
  m.land.mockImplementation(async (_c: unknown, hash: string) => {
    await new Promise((r) => setTimeout(r, 20));
    m.log.push(`landed ${hash}`);
  });
});
afterEach(cleanup);

async function pay() {
  render(<CoinSendPanel from="stellar" to="ethereum" coin="USDT0" />);
  fireEvent.change(screen.getByLabelText("Their Ethereum address"), {
    target: { value: "0x1111111111111111111111111111111111111111" },
  });
  await screen.findByText("4.99");
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.click(screen.getByRole("button", { name: /^Pay 5 USDT0/ }));
}
const UNPAID = /fee was not paid/;

describe("a coin send from Stellar", () => {
  it("submits Xebra's fee only once the send is in a ledger", async () => {
    await pay();
    await vi.waitFor(() =>
      expect(m.log).toEqual(["submit send", "landed send-hash", "submit fee"]),
    );
    await vi.waitFor(() => expect(screen.queryByText("Paying Xebra's fee")).toBeNull());
    expect(screen.queryByText(UNPAID)).toBeNull();
  });

  it("lists the send under Recent transfers, in its own coin", async () => {
    await pay();
    await vi.waitFor(() => expect(readMine()).toHaveLength(1));
    expect(readMine()[0]).toMatchObject({
      tx: "send-hash",
      from: "stellar",
      to: "ethereum",
      coin: "USDT0",
      amount: "4.99",
      arrived: false,
    });
  });

  it("still sends when the fee is declined, and says it was not paid", async () => {
    m.sign.mockImplementation(async (xdr: string) => {
      if (xdr === "fee") throw new Error("User declined");
      return { signedTxXdr: xdr };
    });
    await pay();
    expect(await screen.findByText(UNPAID)).toBeTruthy();
    expect(m.log).toEqual(["submit send", "landed send-hash"]);
  });

  it("shows the failure, takes no fee and lists nothing when Stellar turns the send down", async () => {
    m.land.mockRejectedValue(
      new Error("Transaction x was included in a ledger but failed. Nothing has moved."),
    );
    await pay();
    expect(await screen.findByText("Could not send")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(m.log).toEqual(["submit send"]);
    expect(readMine()).toEqual([]);
  });
});
