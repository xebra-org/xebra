/**
 * The API used the way an app would, on the real testnets, against a running server:
 *
 *   pnpm --filter @xebra/arrive dev        # in one terminal
 *   pnpm --filter @xebra/arrive live:api   # in another
 *
 * It knows nothing of the contracts: it asks for a deposit, signs what it is given and follows it.
 */
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import type { Hex } from "viem";
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts";
import type { Status, Step } from "../src/api/deposits.js";
import { client, testWallet } from "../src/lib/arc.js";
import { net } from "../src/lib/net.js";
import { sleep } from "../src/lib/wait.js";

const site = process.argv[2] ?? "http://localhost:3300";
const beneficiary = Keypair.random().publicKey();

async function api<T>(method: string, path: string, body?: object): Promise<T> {
  const init = body ? { method, body: JSON.stringify(body) } : { method };
  const res = await fetch(site + path, init);
  const answer = await res.json();
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(answer)}`);
  return answer as T;
}

console.log("getting test USDC on Arc");
const keys = { arc: generatePrivateKey(), you: Keypair.random().secret(), stranger: "" };
keys.stranger = Keypair.random().secret();
await net.open(keys);
await net.buyUsdc(keys, 50_000_000n);
await net.sendToArc(keys, 50_000_000n);
await net.landedOnArc(keys);

const order = await api<{ steps: Step[]; quote: object; link: string }>("POST", "/v1/deposits", {
  from: "arc",
  amount: "2.5",
  beneficiary,
});
console.log("sender", privateKeyToAddress(keys.arc), "beneficiary", beneficiary);
console.log(order.quote, order.link);

let burn: Hex = "0x";
for (const { id, tx } of order.steps) {
  burn = await testWallet(keys.arc).sendTransaction({ to: tx.to, data: tx.data });
  await client.waitForTransactionReceipt({ hash: burn });
  console.log(id, burn);
}

let status: Status;
do {
  await sleep(1500);
  status = await api<Status>("GET", `/v1/deposits/arc/${burn}`);
  console.log(status.state);
} while (status.state === "not_found" || status.state === "waiting_for_circle");
assert.equal(status.state, "ready_to_finish");

const [first, second] = await Promise.all([
  api<Status>("POST", `/v1/deposits/arc/${burn}/finish`),
  api<Status>("POST", `/v1/deposits/arc/${burn}/finish`),
]);
console.log(first);
assert.equal(first.state, "deposited");
assert.equal(first.beneficiary, beneficiary);
assert.equal(second.arrival, first.arrival);
