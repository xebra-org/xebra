import { afterEach, describe, expect, it, vi } from "vitest";
import { layerZeroTransfer, withDelivery } from "./chain-readers.mjs";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const row = {
  id: "stellar:1",
  source: "stellar",
  proof: "contract",
  sourceTx: "ab".repeat(32),
  at: "2026-12-24T09:00:00Z",
  domain: 8,
  amount: 63,
};
const NONCE = `0x${"11".repeat(32)}`;
const signed = (destinationDomain, more = {}) => ({
  messages: [
    { status: "complete", eventNonce: NONCE, decodedMessage: { destinationDomain }, ...more },
  ],
});
/** Answers each address by the first part of it that matches. */
const answers = (routes) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => {
      const hit = Object.entries(routes).find(([part]) => String(url).includes(part));
      return hit ? Response.json(hit[1]) : new Response("", { status: 404 });
    }),
  );
afterEach(() => vi.unstubAllGlobals());

describe("withDelivery", () => {
  it("takes the mint Circle names, forwarded by Circle or not", async () => {
    answers({ "/v2/messages/27": signed("8", { destinationMintTxHash: "ExZQ" }) });
    expect(await withDelivery(row, NOW)).toMatchObject({
      to: "sui",
      deliveryTx: "ExZQ",
      deliveryTxUrl: "https://suiscan.xyz/mainnet/tx/ExZQ",
    });
  });

  it("finds a Solana mint on Solana when Circle does not name it", async () => {
    answers({
      "/v2/messages/27": signed("5"),
      solana: { result: [{ signature: "SIG", err: null }] },
    });
    const out = await withDelivery({ ...row, domain: 5 }, NOW);
    expect(out.deliveryTx).toBe("SIG");
    expect(out.claimable).toBeUndefined();
  });

  it("calls it unfinished only when Circle signed over an hour ago and nothing minted it", async () => {
    answers({ "/v2/messages/27": signed("8") });
    expect((await withDelivery(row, NOW)).claimable).toBe(true);
    const fresh = await withDelivery({ ...row, at: "2026-12-24T11:30:00Z" }, NOW);
    expect(fresh.claimable).toBeUndefined();
  });

  it("drops that once it is delivered, and claims nothing when Circle has no record", async () => {
    answers({ "/v2/messages/27": signed("8", { destinationMintTxHash: "ExZQ" }) });
    expect(await withDelivery({ ...row, claimable: true }, NOW)).not.toHaveProperty("claimable");
    answers({});
    expect(await withDelivery(row, NOW)).toEqual(row);
  });

  it("joins an Aptos fee payment to the burn before it", async () => {
    answers({
      "/transactions/by_hash/0xfee": { sender: "0xa", sequence_number: "32" },
      "/accounts/0xa/transactions?start=31": [{ hash: "0xburn", success: true }],
      "/v2/messages/9": signed("3", {
        forwardTxHash: "0xmint",
        decodedMessage: {
          destinationDomain: "3",
          decodedMessageBody: { amount: "17361685" },
        },
      }),
    });
    const fee = { id: "aptos:0xfee", source: "aptos", proof: "fee-payment", sourceTx: "0xfee" };
    const out = await withDelivery({ ...fee, at: row.at, xebraFee: 0.011737, amount: null }, NOW);
    expect(out).toMatchObject({
      sourceTx: "0xburn",
      feeTx: "0xfee",
      amount: 17.361685,
      to: "arbitrum",
      deliveryTx: "0xmint",
    });
  });
});

describe("layerZeroTransfer", () => {
  const message = (status, destination) => ({
    data: [
      {
        pathway: { srcEid: 30600, dstEid: 30390 },
        source: { tx: { from: "GSENDER", blockTimestamp: 1798129243 } },
        transfers: [{ symbol: "USDT0", amount: "1.48985" }],
        status: { name: status },
        destination,
      },
    ],
  });

  it("is a row in its own coin, delivered when LayerZero says so", async () => {
    answers({ layerzero: message("DELIVERED", { tx: { txHash: "0xfe3a" } }) });
    expect(await layerZeroTransfer({ tx: "bd", coin: "USDT0", xebraFee: 0.01015 })).toMatchObject({
      coin: "USDT0",
      source: "stellar",
      to: "monad",
      proof: "layerzero",
      sender: "GSENDER",
      amount: 1.5,
      deliveryTx: "0xfe3a",
    });
  });

  it("is still listed on the way, and nothing when LayerZero has no record", async () => {
    answers({ layerzero: message("INFLIGHT", { status: "WAITING" }) });
    const out = await layerZeroTransfer({ tx: "bd", coin: "USDT0" });
    expect(out.deliveryTx).toBeUndefined();
    answers({});
    expect(await layerZeroTransfer({ tx: "bd", coin: "USDT0" })).toBeNull();
  });
});
