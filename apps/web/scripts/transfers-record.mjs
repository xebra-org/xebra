#!/usr/bin/env node
/**
 * The public record of Xebra's transfers, read from the chains and kept in one JSON file.
 *
 * In production the `transfers record` workflow runs this on a schedule and commits the file to the
 * `proof-data` branch, which the site reads. It runs there and not on the site because reading some
 * thirty chains costs more CPU than the site's hosting plan has to spare. Run it on your machine for
 * a check, or to build the file from nothing. What is read, and how, is in `lib/record-run.mjs`.
 *
 *   - Stellar and Arc: every `BridgeInitiated` event from Xebra's contracts (both Stellar ones).
 *   - Into Stellar: every mint Xebra's relayer accounts signed (Sui, Solana, Aptos to Stellar).
 *   - From Stellar over LayerZero: every coin payment into Xebra's fee account, joined to its send.
 *   - Every row's delivery, from Circle's record of the burn (or the chain's, or LayerZero's).
 *   - Solana and Sui: every payment into Xebra's fee address made in the same transaction as
 *     Circle's burn (the transaction also carries the `xebra` memo on Solana).
 *   - Aptos and EVM chains: every USDC payment into Xebra's fee address, marked `tagged` on EVM when
 *     the transaction carries Xebra's ERC-8021 code.
 *   - `data/transfers-backfill.json`: older transfers the RPCs above no longer serve, written once
 *     by `transfers-backfill.mjs`, each read from the chains and linked the same way.
 *
 * Fee addresses come from NEXT_PUBLIC_XEBRA_FEE_ADDRESS_EVM, _SOLANA, _SUI, _APTOS. When one is unset
 * this reads the address the live site uses, and says so: a family is never skipped in silence.
 *
 *   node scripts/transfers-record.mjs --out <file>     (reads <file> first, if it exists)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { runRecord } from "./lib/record-run.mjs";

const argOut = process.argv.indexOf("--out");
if (argOut === -1) {
  console.error("usage: node scripts/transfers-record.mjs --out <file>");
  process.exit(2);
}
const OUT = resolve(process.argv[argOut + 1]);
const BACKFILL = resolve(
  dirname(new URL(import.meta.url).pathname),
  "data/transfers-backfill.json",
);

/** A warning GitHub shows on the run's page when run there, not only in its log. */
function warn(message) {
  if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Transfers record::${message}`);
  else console.warn(`WARNING: ${message}`);
}

let state = { cursors: {}, transfers: [] };
try {
  state = JSON.parse(readFileSync(OUT, "utf8"));
} catch {}

let backfill = [];
try {
  backfill = JSON.parse(readFileSync(BACKFILL, "utf8")).transfers ?? [];
} catch (e) {
  warn(`the backfill file could not be read (${e.message}); older transfers are missing.`);
}

const out = await runRecord({
  state,
  backfill,
  warn,
  // GitHub runs scheduled jobs hours apart, and the fastest chains add 100,000 blocks in that time.
  evmBudgetMs: 20 * 60_000,
  fees: {
    evm: process.env.NEXT_PUBLIC_XEBRA_FEE_ADDRESS_EVM,
    solana: process.env.NEXT_PUBLIC_XEBRA_FEE_ADDRESS_SOLANA,
    sui: process.env.NEXT_PUBLIC_XEBRA_FEE_ADDRESS_SUI,
    aptos: process.env.NEXT_PUBLIC_XEBRA_FEE_ADDRESS_APTOS,
  },
});
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
const { totals, lastRunErrors = [] } = out;
console.log(
  `${totals.transfers} transfer(s), ${totals.usdcSent} USDC, ${totals.chains} chains, ${totals.routes} routes, ${totals.xebraFees} USDC in fees; ${lastRunErrors.length} source(s) not read. Wrote ${OUT}`,
);
// A source that timed out may still have requests in flight; the record is written, so stop.
process.exit(0);
