import { Keypair } from "@stellar/stellar-sdk";
import { client } from "../lib/arc.js";
import { readAttested } from "../lib/circle.js";
import { ARC } from "../lib/config.js";
import * as stellar from "../lib/stellar.js";
import type { Networks } from "./deposits.js";

/**
 * The account that submits arrivals: made on first use with free test XLM, and forgotten when the
 * process ends. There is no key to configure or to leak.
 */
let submitter: Promise<Keypair> | undefined;
function openSubmitter(): Promise<Keypair> {
  submitter ??= (async () => {
    const pair = Keypair.random();
    await stellar.friendbot(pair.publicKey());
    return pair;
  })().catch((e) => {
    submitter = undefined;
    throw e;
  });
  return submitter;
}

/** One at a time: an account's transactions carry a running number, and two would share one. */
let queue: Promise<unknown> = Promise.resolve();

export const live: Networks = {
  sharesFor: stellar.sharesFor,
  async burnedAt(tx) {
    const receipt = await client.getTransactionReceipt({ hash: tx }).catch((e) => {
      if (e instanceof Error && e.name === "TransactionReceiptNotFoundError") return undefined;
      throw e;
    });
    if (receipt?.status !== "success") return undefined;
    return Number((await client.getBlock({ blockNumber: receipt.blockNumber })).timestamp);
  },
  attested: (tx) => readAttested(ARC.domain, tx),
  findArrival: stellar.findArrival,
  arrive(m) {
    const run = queue.then(async () => stellar.arrive(await openSubmitter(), m));
    queue = run.catch(() => undefined);
    return run;
  },
};
