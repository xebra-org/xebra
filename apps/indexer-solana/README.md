Not deployed. Part of the intent-layer design.

# @xebra/indexer-solana

Solana watcher. It follows known solver wallets for delivery transactions and publishes normalized `Delivery` events to the event backbone. `src/watch.ts` explains why it watches addresses rather than a contract.

See [`docs/architecture.md`](../../docs/architecture.md) §8 for where it sits in the intent-layer design.
