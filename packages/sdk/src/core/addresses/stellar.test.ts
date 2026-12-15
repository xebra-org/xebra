import { describe, expect, test } from "vitest";
import { Keypair, StrKey } from "@stellar/stellar-base";
import { STELLAR_RECIPIENT_FORMAT, checkStellarRecipient } from "./stellar.js";

const G = Keypair.random().publicKey();
const M = StrKey.encodeMed25519PublicKey(
  Buffer.concat([Buffer.from(StrKey.decodeEd25519PublicKey(G)), Buffer.alloc(8, 1)]),
);
const C = StrKey.encodeContract(Buffer.alloc(32, 2));

describe("checkStellarRecipient", () => {
  test("accepts G and M addresses with trimming", () => {
    expect(checkStellarRecipient(`  ${G}  `)).toEqual({ ok: true });
    expect(checkStellarRecipient(M)).toEqual({ ok: true });
  });

  test("returns quiet failure on blank input", () => {
    expect(checkStellarRecipient("")).toEqual({ ok: false });
    expect(checkStellarRecipient("   ")).toEqual({ ok: false });
  });

  test("refuses C contract addresses and invalid strings with STELLAR_RECIPIENT_FORMAT", () => {
    expect(checkStellarRecipient(C)).toEqual({ ok: false, error: STELLAR_RECIPIENT_FORMAT });
    expect(checkStellarRecipient("not-a-stellar-address")).toEqual({
      ok: false,
      error: STELLAR_RECIPIENT_FORMAT,
    });
  });
});
