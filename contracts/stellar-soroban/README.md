# @xebra/stellar-soroban

`XebraEscrow` holds funds on Stellar for transfers from Stellar to Solana, in the self-hosted intent
design. **It is not on mainnet, and nothing deployed uses it.**

It follows the same states and economics as the escrow in `contracts/arc-evm`. The comment at the top of
`src/lib.rs` lists where the two differ: signing, bonds, decimals, storage lifetime and the proof of
delivery.

## Test

```bash
cargo test
```

The 14 tests cover both dispute outcomes, nonce replay, expired intents, the wrong source token, double
claims and the minimum bond. There is no test for a bad signature or the wrong arbiter, because Soroban
itself checks both (`require_auth` and `require_auth_for_args`).

## Build (wasm)

```bash
cargo build --release --target wasm32v1-none
```

You need Rust 1.84 or later. Use the `wasm32v1-none` target: with a recent `rustc`, Soroban does not support
`wasm32-unknown-unknown` (see the comment in `Cargo.toml`).

## Deploy

```bash
stellar contract deploy \
  --wasm target/wasm32v1-none/release/xebra_escrow_soroban.wasm \
  --source <deployer-key> \
  --network testnet \
  -- \
  --usdc <usdc-sac-address> \
  --arbiter <arbiter-address> \
  --challenge-window-secs 1800
```
