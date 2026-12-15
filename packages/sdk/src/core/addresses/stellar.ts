import { StrKey } from "@stellar/stellar-base";
import type { AddressCheck } from "./solana.js";
import { isMuxedStellarAddress } from "../cctp/sui-stellar.js";

export const STELLAR_RECIPIENT_FORMAT =
  "The recipient must be a Stellar account address starting with G, or an exchange deposit address starting with M.";

export function checkStellarRecipient(input: string): AddressCheck {
  const value = input.trim();
  if (value === "") return { ok: false };
  if (StrKey.isValidEd25519PublicKey(value) || isMuxedStellarAddress(value)) {
    return { ok: true };
  }
  return { ok: false, error: STELLAR_RECIPIENT_FORMAT };
}
