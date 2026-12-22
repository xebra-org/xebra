Not deployed. Part of the intent-layer design.

# @xebra/arbiter-service

KMS-backed `resolve()` submitter for the v1 admin-arbiter role. When an `IntentChallenged` event lands, it checks the solver's claim against the actual destination-chain delivery (through `@xebra/chain-adapters`) and submits `resolve()` on the escrow that raised the challenge. Entry point: `src/index.ts`.

See [`docs/architecture.md`](../../docs/architecture.md) §8 for where it sits in the intent-layer design.
