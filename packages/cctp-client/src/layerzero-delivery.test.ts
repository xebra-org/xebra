import { describe, expect, it, vi } from "vitest";
import { fetchLayerZeroDelivery, parseLayerZeroDelivery } from "./layerzero-delivery.js";

describe("LayerZero delivery status", () => {
  it("parses delivered, inflight, confirming, and failed recorded responses", () => {
    expect(
      parseLayerZeroDelivery({
        data: [
          {
            status: { name: "DELIVERED" },
            destination: { tx: { txHash: "0xdst123" } },
          },
        ],
      }),
    ).toEqual({ status: "known", state: "delivered", dstTxHash: "0xdst123", reason: null });

    expect(parseLayerZeroDelivery({ data: [{ status: { name: "CONFIRMING" } }] })).toEqual({
      status: "known",
      state: "confirming",
      dstTxHash: null,
      reason: null,
    });

    expect(
      parseLayerZeroDelivery({
        data: [{ status: { name: "PAYLOAD_STORED", message: "execution reverted" } }],
      }),
    ).toEqual({
      status: "known",
      state: "failed",
      dstTxHash: null,
      reason: "execution reverted",
    });
  });

  it("never reports 'could not check' (5xx or timeout) as failed or not delivered", async () => {
    const down = await fetchLayerZeroDelivery("0xabc", {
      fetch: vi.fn(async () => new Response("err", { status: 503 })) as unknown as typeof fetch,
    });
    expect(down.status).toBe("unknown");

    const timedOut = await fetchLayerZeroDelivery("0xabc", {
      fetch: vi.fn(async () => {
        throw new DOMException("timeout", "TimeoutError");
      }) as unknown as typeof fetch,
    });
    expect(timedOut.status).toBe("unknown");
  });

  it("treats 404 (not indexed yet) as known inflight", async () => {
    const notIndexed = await fetchLayerZeroDelivery("0xabc", {
      fetch: vi.fn(async () => new Response("{}", { status: 404 })) as unknown as typeof fetch,
    });
    expect(notIndexed).toEqual({
      status: "known",
      state: "inflight",
      dstTxHash: null,
      reason: null,
    });
  });
});
