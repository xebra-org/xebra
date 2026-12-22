Not deployed. Part of the intent-layer design.

# @xebra/solver

Multi-chain fill bot. v1 scope: Stellar→Solana only (this build's new corridor).

`fill-loop.ts` is the tested orchestration core (`processOpenedIntent`: quote → fill → claim,
against injected `FillAdapter`/`ClaimAdapter` interfaces — 4 tests, no live network needed).
`adapters/solana-fill.ts` and `adapters/stellar-claim.ts` are the concrete v1 implementations:

- **Solana fill**: direct-inventory-match delivery (ATA-create + transfer + memo, via
  `@xebra/chain-adapters`). `quote()` is unit-tested (3 tests). `fill()` has run for real, on
  2026-11-05, against a **local** `solana-test-validator` (not a public cluster; devnet's faucet
  was closed) and was checked afterwards with `verifyDelivery`. That run found the memo had to be
  text. It delivers exactly `minDestAmount` with no margin or price check, and Jupiter
  swap-route splicing for "solver only holds USDC" isn't implemented, so it cannot swap yet.
- **Stellar claim**: calls `claim` on the Stellar-source XebraEscrow via `@stellar/stellar-sdk`
  (`Contract.call` + `TransactionBuilder` + `rpc.Server.prepareTransaction`/`sendTransaction`)
  and confirms through Horizon, because stellar-sdk 13 cannot decode protocol 23+ result
  metadata. Run live against Stellar testnet on 2026-11-05.

## Running it

One process, no event bus and no database. `index.ts` polls Soroban RPC (`poll-intents.ts`, same
decoder as `apps/indexer-stellar`), re-reads each escrow from the chain before spending anything
(`readEscrow` from `@xebra/chain-adapters`: it must be `Open` with at least 180 s to expiry),
delivers, writes the delivery to `SOLVER_STATE_FILE` (`journal.ts`), then claims and waits for the
claim to land. A restart between delivery and claim retries only the claim. Needs
`SOLANA_RPC_URL`, `SOROBAN_RPC_URL`, `STELLAR_NETWORK_PASSPHRASE`, `STELLAR_ESCROW_CONTRACT_ID`,
`SOLVER_SOLANA_KEYPAIR`, `SOLVER_STELLAR_SECRET`, `HORIZON_URL` (only to confirm that a claim
landed); optional `SOLVER_STATE_FILE`, `POLL_INTERVAL_MS`,
`SOROBAN_START_LEDGER`. Back the state file up: losing it is the one way to deliver twice, and the
on-chain check is the only other guard.

`e2e/testnet-poll.mts` is the live testnet run with a stubbed Solana delivery, and
`e2e/devnet-real-fill.mts` the run with a real one (on a local validator so far); see
`scripts/e2e-demo/README.md`.

`decode-intent-event.ts` reconstructs an `IntentV2` directly from a live `IntentOpened`
`ChainEvent`'s payload (5 tests) rather than reading back the `intents` rows `apps/projector` writes
from the same events.

Inventory tracking in `index.ts` reads the solver's real SPL balance for the destination mint.
