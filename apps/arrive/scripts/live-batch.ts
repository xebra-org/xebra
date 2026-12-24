/**
 * The batch page's flow on the real testnets, with no browser: `pnpm --filter @xebra/arrive live:batch`.
 * One batch is refused whole, then five people on five chains are paid with one signature.
 */
import { randomBytes } from "node:crypto";
import { Batch } from "../src/batch.js";
import { batchNet } from "../src/lib/batch-net.js";
import { CHAINS, CHAIN_IDS, type Payment } from "../src/payments.js";

const start = Date.now();
const say = (...words: unknown[]) =>
  console.log(`${((Date.now() - start) / 1000).toFixed(0).padStart(4)}s`, ...words);
const need = (ok: boolean, what: string) => {
  if (!ok) throw new Error(`FAILED: ${what}. ${batch.get().error ?? ""}`);
  say(what);
};

const list: Payment[] = CHAIN_IDS.map((chain, i) => ({
  chain,
  address: `0x${randomBytes(20).toString("hex")}`,
  amount: 3_000_000n + BigInt(i) * 250_000n,
}));

const batch = new Batch(async () => batchNet);
await batch.pay(list, { spoil: true });
need(batch.get().refused, "a batch with one impossible payment is refused whole");

const seen = new Set<string>();
batch.subscribe(() => {
  const s = batch.get();
  if (s.link && !seen.has(s.link)) say("paid", s.link);
  if (s.link) seen.add(s.link);
  s.arrived.forEach((a, i) => {
    const p = s.payments[i];
    if (!p || a.state === "waiting" || seen.has(p.address)) return;
    seen.add(p.address);
    say(CHAINS[p.chain].name, a.state, a.link);
  });
});
await batch.pay(list);
need(batch.get().link !== null, "five people paid in one transaction");
need(
  batch.get().arrived.every((a) => a.state === "delivered"),
  "every payment delivered",
);
