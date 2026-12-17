import { describe, expect, it } from "vitest";
import { type TransferStatus, applyArrivalEventStatus } from "./service";

const BASE_STATUS: TransferStatus = {
  state: "needs_claim",
  chain: "sui",
  tx: "0xburn",
  deliveryTx: null,
  reason: null,
  claimUrl: "https://xebra.exchange/claim?tx=0xburn",
  circleState: "complete",
};

describe("applyArrivalEventStatus", () => {
  it("marks the transfer delivered from an arrival event and clears claimUrl", () => {
    const out = applyArrivalEventStatus(BASE_STATUS, {
      delivered: true,
      deliveryTx: "stellar-arrival-tx-hash",
    });
    expect(out.state).toBe("delivered");
    expect(out.deliveryTx).toBe("stellar-arrival-tx-hash");
    expect(out.claimUrl).toBeNull();
  });

  it("leaves status unchanged when no arrival event has delivered yet", () => {
    expect(applyArrivalEventStatus(BASE_STATUS, null)).toEqual(BASE_STATUS);
    expect(applyArrivalEventStatus(BASE_STATUS, { delivered: false })).toEqual(BASE_STATUS);
  });
});
