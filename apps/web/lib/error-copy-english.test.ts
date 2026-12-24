import type { OftErrorCode } from "@xebra/sdk/core";
import { describe, expect, it } from "vitest";
import { stellarFinishError } from "../app/claim/stellar-claim-error";
import {
  addressKind,
  friendlyAddressError,
  receiverMismatch,
  receiverRefusal,
} from "./address-family";
import { STELLAR_USDC, askMessage, canHold, receiveVerdict } from "./stellar-can-hold";
import { MEMO_TEXT_REFUSED, applyMemo } from "./stellar-memo";
import { describeError, fromClassified, messageError, oftUserError } from "./user-error";
import type { ClassifiedError } from "./wallet-error";

/** What an English reader sees, pinned so moving strings into messages cannot change a word. */

const CODES: OftErrorCode[] = [
  "paused",
  "send_limit",
  "insufficient_fee",
  "recipient_cannot_receive",
  "bad_recipient",
  "no_route",
  "insufficient_balance",
  "bad_amount",
  "quote_failed",
];

const KINDS = [
  "declined",
  "popup",
  "pending",
  "wrong_network",
  "funds",
  "onchain",
  "network",
  "timeout",
  "unknown",
] as const;

const classified = (kind: (typeof KINDS)[number]): ClassifiedError => ({
  kind,
  message: "x",
  maybeSent: false,
  raw: "x",
});

describe("user errors in English", () => {
  it.each(KINDS)("a %s failure, with and without a wallet, network and fee token", (kind) => {
    const full = { wallet: "Freighter", chain: "Stellar", feeToken: "XLM" };
    expect([
      fromClassified(classified(kind), full),
      fromClassified(classified(kind)),
    ]).toMatchSnapshot();
  });

  it("an unreadable raw failure, and one the app wrote itself", () => {
    const raw: ClassifiedError = { kind: "onchain", message: "m", maybeSent: false, raw: "{x}\n" };
    expect(fromClassified(raw, { wallet: "MetaMask" })).toMatchSnapshot();
    const own: ClassifiedError = {
      kind: "network",
      message: "Circle did not answer.",
      maybeSent: false,
      raw: "ECONNRESET",
    };
    expect(fromClassified(own)).toMatchSnapshot();
  });

  it("errors thrown while connecting, signing or sending", () => {
    const uncertain = Object.assign(new Error("lost"), {
      mayHaveSent: true,
      txHash: "ab".repeat(32),
    });
    const unsure = Object.assign(new Error("lost"), { name: "UncertainSubmitError" });
    expect([
      describeError(uncertain, { wallet: "Freighter" }),
      describeError(unsure),
      describeError(new Error("Freighter is not connected"), { wallet: "Freighter" }),
      describeError(new Error("wallet not found")),
      describeError(new Error("The network rejected the transaction"), { chain: "Base" }),
    ]).toMatchSnapshot();
  });

  it("a message the app wrote, with and without a title", () => {
    expect([
      messageError("We could not get Circle's delivery fee just now."),
      messageError("Nothing was sent.", { title: "Check it", steps: ["Try later."] }),
    ]).toMatchSnapshot();
  });

  it.each(CODES)("a LayerZero send stopped by %s", (code) => {
    const ctx = { coin: "USDT0", to: "Base", feeToken: "ETH" };
    expect([oftUserError(code, ctx), oftUserError(code)]).toMatchSnapshot();
  });
});

describe("address and memo words in English", () => {
  const G = `G${"A".repeat(55)}`;
  const M = `M${"A".repeat(68)}`;
  const EVM = `0x${"a".repeat(40)}`;
  const HEX64 = `0x${"a".repeat(64)}`;
  const SOL = "DtG5HoH4WKC6HjmdTm4k7PNreyQmB1UmpFfqHMCeNj9y";
  const names = (c: string) => ({ stellar: "Stellar", solana: "Solana", base: "Base" })[c] ?? c;

  it("an address that belongs on another network", () => {
    const options = ["stellar", "solana", "base"];
    expect([
      receiverMismatch(EVM, "stellar", "solana", options, names),
      receiverMismatch(HEX64, "stellar", "base", options, names),
      receiverMismatch(SOL, "stellar", "solana", options, names),
      receiverMismatch(G, "base", "stellar", options, names),
      receiverMismatch(G, "base", "solana", ["base"], names),
      receiverMismatch(G, "base", "solana", options, names),
    ]).toMatchSnapshot();
    expect([addressKind(G), addressKind(M), addressKind(EVM), addressKind(SOL)]).toMatchSnapshot();
  });

  it("addresses that are never someone's wallet", () => {
    expect([
      receiverRefusal(`S${"A".repeat(55)}`, "stellar"),
      receiverRefusal(`C${"A".repeat(55)}`, "stellar"),
      receiverRefusal(`C${"A".repeat(55)}`, "base"),
      receiverRefusal(STELLAR_USDC.mainnet.issuer, "stellar"),
      receiverRefusal(G, "stellar"),
    ]).toMatchSnapshot();
  });

  it("a checker's verdict, said for people", () => {
    expect([
      friendlyAddressError("bad checksum", "Stellar"),
      friendlyAddressError("the all-zero address is not a wallet", "Base"),
      friendlyAddressError("decodes to 31 bytes", "Solana"),
      friendlyAddressError("burn address", "Base"),
    ]).toMatchSnapshot();
  });

  it("the memo's refusals", () => {
    expect(MEMO_TEXT_REFUSED).toMatchSnapshot();
    const gAccount = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
    expect([
      applyMemo(gAccount, "12", { carries: false }),
      applyMemo(M, "12"),
      applyMemo("nope", "12"),
      applyMemo(gAccount, "abc"),
      applyMemo(gAccount, "18446744073709551616"),
      applyMemo(gAccount, ""),
    ]).toMatchSnapshot();
  });

  it("whether a Stellar address can receive, and what to ask for", () => {
    const usdc = STELLAR_USDC.mainnet;
    const account = (balances: object[]) => ({ balances }) as never;
    const line = {
      asset_type: "credit_alphanum4",
      asset_code: "USDC",
      asset_issuer: usdc.issuer,
      balance: "0",
    };
    const holdings = [
      canHold(null, [usdc]),
      canHold(account([]), [usdc]),
      canHold(account([{ ...line, is_authorized: false }]), [usdc]),
      canHold(account([{ ...line, limit: "1" }]), [usdc], 5),
      canHold(account([line]), [usdc]),
    ];
    expect(holdings.map((h) => receiveVerdict(h, "USDC"))).toMatchSnapshot();
    expect([
      askMessage("inactive", "XLM"),
      askMessage("inactive", "USDC"),
      askMessage("no-trustline", "USDC"),
    ]).toMatchSnapshot();
  });

  it("finishing a transfer into Stellar from /claim", () => {
    const declined = Object.assign(new Error("User declined access"), {});
    expect([
      stellarFinishError(declined, "Freighter"),
      stellarFinishError(new Error("something odd happened"), "Freighter"),
      stellarFinishError(Object.assign(new Error("lost"), { mayHaveSent: true })),
    ]).toMatchSnapshot();
  });
});
