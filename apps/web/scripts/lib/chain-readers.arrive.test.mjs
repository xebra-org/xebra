import assert from "node:assert/strict";
import test from "node:test";
import { xdr } from "@stellar/stellar-sdk";
import { parseRelayedStellarOp } from "./chain-readers.mjs";

function makeCctpV2Message({ sourceDomain = 6, destinationDomain = 27, amount = 25_000_000n } = {}) {
  const buf = Buffer.alloc(148 + 228);
  buf.writeUInt32BE(1, 0); // CCTP V2
  buf.writeUInt32BE(sourceDomain, 4);
  buf.writeUInt32BE(destinationDomain, 8);
  const body = buf.subarray(148);
  body.writeUInt32BE(1, 0); // BurnMessageV2
  body.writeBigUInt64BE(amount, 92); // low 8 bytes of 32-byte amount at 68..100
  return buf;
}

function makeOp(fnName, cctpBytes, extra = {}) {
  return {
    type: "invoke_host_function",
    transaction_successful: true,
    transaction_hash: "a".repeat(64),
    created_at: "2026-12-17T00:00:00Z",
    parameters: [
      { type: "Address", value: "" },
      { type: "Sym", value: xdr.ScVal.scvSymbol(fnName).toXDR("base64") },
      { type: "Bytes", value: xdr.ScVal.scvBytes(cctpBytes).toXDR("base64") },
    ],
    ...extra,
  };
}

test("parseRelayedStellarOp counts arrive calls and records the arrival event outcome", () => {
  const op = makeOp("arrive", makeCctpV2Message({ sourceDomain: 6, amount: 25_000_000n }), {
    arrivalEvent: { outcome: "deliver-swapped" },
  });
  const parsed = parseRelayedStellarOp(op);
  assert.ok(parsed);
  assert.equal(parsed.name, "arrive");
  assert.equal(parsed.message.sourceDomain, 6);
  assert.equal(parsed.message.destinationDomain, 27);
  assert.equal(parsed.message.amount, 25_000_000n);
  assert.equal(parsed.arrivalOutcome, "deliver-swapped");
});

test("parseRelayedStellarOp still accepts mint_and_forward and ignores unrelated calls", () => {
  const fwd = parseRelayedStellarOp(makeOp("mint_and_forward", makeCctpV2Message()));
  assert.ok(fwd);
  assert.equal(fwd.name, "mint_and_forward");
  assert.equal(fwd.arrivalOutcome, null);

  assert.equal(parseRelayedStellarOp(makeOp("transfer", makeCctpV2Message())), null);
});
