Not deployed. Part of the intent-layer design.

# @xebra/indexer-arc

Arc (EVM) chain watcher. It normalizes `IntentOpened`, `Claimed`, `Challenged`, `Resolved`, `Finalized` and `Refunded` events from `XebraEscrow` and publishes them to the Redpanda event backbone. Decoding lives in `@xebra/chain-adapters`; this app is the live wiring.

See [`docs/architecture.md`](../../docs/architecture.md) §8 for where it sits in the intent-layer design.
