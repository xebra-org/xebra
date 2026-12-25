import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MY_TRANSFERS_KEY } from "../../lib/my-transfers";
import { MyTransfers } from "./my-transfers";

const SENDER = "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";
const row = (over: object) => ({
  id: "a",
  source: "stellar",
  to: "monad",
  proof: "layerzero",
  sourceTx: "a",
  sourceTxUrl: "https://stellar.expert/explorer/public/tx/a",
  deliveryTx: "0xd",
  deliveryTxUrl: "https://monadscan.com/tx/0xd",
  at: "2026-12-24T16:20:43.000Z",
  sender: SENDER,
  coin: "USDT0",
  amount: 1.48985,
  ...over,
});

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("names the coin each transfer in the record sent", async () => {
  const transfers = [
    row({}),
    row({ id: "b", sourceTx: "b", proof: "contract", coin: "USDC", amount: 24 }),
  ];
  vi.stubGlobal("fetch", async () =>
    Response.json({ updatedAt: "2026-12-25T00:00:00.000Z", transfers }),
  );
  render(<MyTransfers senders={[SENDER]} onConnect={() => {}} />);
  expect(await screen.findByText("1.48985 USDT0")).toBeTruthy();
  expect(screen.getByText("24 USDC")).toBeTruthy();
});

it("names the coin of a transfer only this device has seen", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }));
  localStorage.setItem(
    MY_TRANSFERS_KEY,
    JSON.stringify([
      {
        tx: "c",
        from: "stellar",
        to: "ethereum",
        sender: SENDER,
        receiver: "0x1111111111111111111111111111111111111111",
        amount: "4.99",
        coin: "PYUSD",
        at: Date.parse("2026-12-25T10:00:00Z"),
        arrived: true,
        href: "https://layerzeroscan.com/tx/c",
      },
    ]),
  );
  render(<MyTransfers senders={[SENDER]} onConnect={() => {}} />);
  expect(await screen.findByText("4.99 PYUSD")).toBeTruthy();
});
