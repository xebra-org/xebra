/**
 * The demo's whole path on the real testnets, without a browser:
 *
 *   pnpm --filter @xebra/arrive live
 *
 * Makes its own throwaway accounts and needs no key, faucet or settings. Ends with exit code 1 if
 * any promise the page makes does not hold.
 */
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts";
import { arcUsdc, arrivalBurn, burnOnArc, testWallet } from "../src/lib/arc.js";
import { attested } from "../src/lib/circle.js";
import { ARC } from "../src/lib/config.js";
import * as stellar from "../src/lib/stellar.js";
import { until } from "../src/lib/wait.js";

const started = Date.now();
const say = (...what: unknown[]) =>
  console.log(`${((Date.now() - started) / 1000).toFixed(0).padStart(4)}s`, ...what);

const you = Keypair.random();
const stranger = Keypair.random();
const arcKey = generatePrivateKey();
const arcAddress = privateKeyToAddress(arcKey);

await Promise.all([stellar.friendbot(you.publicKey()), stellar.friendbot(stranger.publicKey())]);
say("accounts", you.publicKey(), arcAddress);
say("bought USDC", await stellar.buyUsdc(you, 50_000_000n));
say("sent to Arc", await stellar.sendToArc(you, arcAddress, 50_000_000n));
const held = await until(
  async () => {
    const b = await arcUsdc(arcAddress);
    return b > 0n ? b : undefined;
  },
  { everyMs: 2000, forMs: 300_000, otherwise: "nothing arrived on Arc" },
);
say("on Arc:", held);

const amount = 2_000_000n;
const quote = await stellar.sharesFor(amount * 10n);
say("vault gives", quote);
const burn = await burnOnArc(
  testWallet(arcKey),
  arrivalBurn({ beneficiary: you.publicKey(), amount, minShares: (quote * 98n) / 100n }),
);
say("burned on Arc", burn);
const message = await attested(ARC.domain, burn);
say("Circle signed");
const no = await stellar.tryToTake(stranger.publicKey(), message);
say("stranger refused, code", no.code);
const before = await stellar.balances(you.publicKey());
const done = await stellar.arrive(stranger, message);
const after = await stellar.balances(you.publicKey());
say("arrived", done.hash, done.receipt, before, after);
assert.equal(done.receipt.outcome, "deposited");
assert.equal(after.shares - before.shares, done.receipt.shares);
await assert.rejects(stellar.arrive(stranger, message), stellar.Refused);
say("replay refused");

const bad = await burnOnArc(
  testWallet(arcKey),
  arrivalBurn({ beneficiary: you.publicKey(), amount, minShares: quote * 1000n }),
);
const second = await attested(ARC.domain, bad);
say("second transfer signed, asks for too much", bad);
await assert.rejects(stellar.arrive(stranger, second), (e) => {
  assert(e instanceof stellar.Refused);
  say("deposit refused", e.code, e.calls);
  return e.calls.includes("deposit");
});
const plain = await stellar.arrivePlain(you, second);
say("taken as plain USDC", plain.hash, plain.receipt, await stellar.balances(you.publicKey()));
assert.equal(plain.receipt.outcome, "fallback");
say("all good");
