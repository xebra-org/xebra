/** What the batch page asks of the networks. Loaded on the first click, like `net.ts`. */
import { Keypair } from "@stellar/stellar-sdk";
import { Buffer } from "buffer/";
import type { Payment } from "../payments.js";
import { deliveries } from "./circle.js";
import * as stellar from "./stellar.js";

// The SDK's request encoder is written for Node and for bundlers that supply this.
globalThis.Buffer ??= Buffer as unknown as typeof globalThis.Buffer;

export const batchNet = {
  price: (payments: Payment[]) =>
    Promise.all(payments.map(async (p) => ({ ...p, price: await stellar.pricePayment(p) }))),
  /** A throwaway account holding `usdc` (6 decimals). Its key never leaves this tab. */
  async open(usdc: bigint): Promise<string> {
    const pair = Keypair.random();
    await stellar.friendbot(pair.publicKey());
    await stellar.buyUsdc(pair, usdc * 10n);
    return pair.secret();
  },
  pay: (secret: string, payments: stellar.PricedPayment[]) =>
    stellar.payBatch(Keypair.fromSecret(secret), payments),
  deliveries,
  isRefusal: (e: unknown) => e instanceof stellar.Refused,
};

export type BatchNet = typeof batchNet;
