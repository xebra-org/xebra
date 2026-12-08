import { APPROVAL_TTL_LEDGERS } from "@xebra/sdk/build";
import { describe, expect, it, vi } from "vitest";
import { VEIL_APPROVAL_TTL_LEDGERS, submitBridgeWithVeil } from "./veil-bridge";
import type { VeilRequest, VeilSession } from "./wallets/veil";

const WRAPPER = "CBFPNKGW74AVIC6JKUABIRWI2B4ZJWPSJTVGQD2VTMGCK3BSRR2AW7JC";
const WALLET = "CCR6YO37MPPWN2764D35MQ6RUMV23S4VNF4VT4JQSUXBVGGYKHXGFZ36";
const HASH = "a".repeat(64);
const NOW = 1_800_000_000_000;

function session(result: Record<string, unknown>) {
  const sent: VeilRequest[] = [];
  const s: VeilSession = {
    send: vi.fn(async (r: VeilRequest) => {
      sent.push(r);
      return result;
    }),
    close: vi.fn(),
  };
  return { s, sent };
}

const server = { getLatestLedger: vi.fn(async () => ({ sequence: 1000 })) };

const PARAMS = {
  wrapperContractId: WRAPPER,
  user: WALLET,
  amount: 50_000_000n,
  destinationDomain: 26,
  mintRecipient: new Uint8Array(32).fill(1),
  maxFee: 2_000_000n,
  minFinalityThreshold: 2000,
  recipientNeedsAccount: false,
  recipientOwner: null,
  maxWrapperFee: 2_005_000n,
  ttlSeconds: 900,
};

const OK = {
  ok: true,
  type: "invoke",
  hash: HASH,
  contract: WRAPPER,
  method: "bridge",
  signer: WALLET,
};

describe("submitBridgeWithVeil", () => {
  it("asks Veil for one bridge() call on the wrapper and returns the hash Veil sent", async () => {
    const { s, sent } = session(OK);
    await expect(submitBridgeWithVeil(s, server, PARAMS, NOW)).resolves.toEqual({ txHash: HASH });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: "invoke", contract: WRAPPER, method: "bridge" });
  });

  it("ends Circle's allowance inside the wrapper's window and Veil's cap, counted from the latest ledger", async () => {
    const { s, sent } = session(OK);
    await submitBridgeWithVeil(s, server, PARAMS, NOW);
    const req = sent[0];
    if (req?.type !== "invoke" || req.args[0]?.type !== "struct")
      throw new Error("expected a struct");
    const field = (n: string) =>
      req.args[0]?.type === "struct"
        ? req.args[0].fields.find((f) => f.name === n)?.value
        : undefined;
    // The wrapper refuses an allowance further out than its own window (Error #37), Veil one
    // past 150 ledgers: the smaller of the two must win.
    expect(VEIL_APPROVAL_TTL_LEDGERS).toBeLessThanOrEqual(APPROVAL_TTL_LEDGERS);
    expect(VEIL_APPROVAL_TTL_LEDGERS).toBeLessThanOrEqual(150);
    expect(field("approval_expiration_ledger")).toBe(String(1000 + VEIL_APPROVAL_TTL_LEDGERS));
    expect(field("deadline")).toBe(String(NOW / 1000 + 900));
    expect(field("recipient_owner")).toBe("0".repeat(64));
  });

  it("refuses an answer for another contract, method or wallet instead of tracking the wrong hash", async () => {
    for (const bad of [
      { ...OK, contract: "COTHER" },
      { ...OK, method: "approve" },
      { ...OK, signer: "CSOMEONEELSE" },
      { ...OK, hash: "not-a-hash" },
    ]) {
      const { s } = session(bad);
      await expect(submitBridgeWithVeil(s, server, PARAMS, NOW)).rejects.toThrow(/Veil/);
    }
  });

  it("checks the request before opening anything on the network", async () => {
    const { s } = session(OK);
    await expect(submitBridgeWithVeil(s, server, { ...PARAMS, amount: 0n }, NOW)).rejects.toThrow(
      /greater than zero/,
    );
    await expect(
      submitBridgeWithVeil(s, server, { ...PARAMS, ttlSeconds: 4000 }, NOW),
    ).rejects.toThrow(/ttlSeconds/);
    expect(s.send).not.toHaveBeenCalled();
  });
});
