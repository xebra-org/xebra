Not deployed. Part of the intent-layer design.

# @xebra/indexer-stellar

Stellar watcher. It polls the Stellar-source `XebraEscrow` contract (Soroban RPC `getEvents`) and, for the Arc → Stellar corridor, fulfillment payments to known destination addresses (Horizon), and publishes them to the event backbone. Decoding lives in `@xebra/chain-adapters`.

See [`docs/architecture.md`](../../docs/architecture.md) §8 for where it sits in the intent-layer design.
