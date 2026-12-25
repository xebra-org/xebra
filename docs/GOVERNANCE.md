# Governance

Who can change what on the live Stellar wrapper (`cctpWrapperV2` in `deployments/mainnet.json`), and how
fast. The contract enforces all of it, in `contracts/stellar-cctp-wrapper-v2/src/lib.rs`. The retired v1 has
the same roles and delay, but no `tighten_domain`.

## Two separate roles

| Role | Can do | Held by |
|---|---|---|
| **ADMIN** | propose/commit parameter, admin, pauser, fee-recipient, and domain changes; withdraw accrued fees; unpause | see [`deployments/mainnet.json`](../deployments/mainnet.json) |
| **PAUSER** | `pause()`, `cancel_pending` (veto every pending change), and `tighten_domain` / `remove_domain` (turn a destination's forwarding off, lower its caps, or drop it). All take effect at once, and none can loosen anything | see [`deployments/mainnet.json`](../deployments/mainnet.json) |

**`ADMIN` and `PAUSER` must be different keys held by different people.** The pauser exists so a
compromised admin can still be stopped by someone who is not the attacker. v1's deploy script
(`scripts/deploy-cctp-wrapper.sh`) warns if the two match, but it cannot tell who holds each key. v2's
(`scripts/deploy-cctp-wrapper-v2.sh`) reuses v1's. The current addresses are in
`deployments/mainnet.json`.

## The timelock

Every admin action except pausing follows the same two-step, 48-hour pattern
(`TIMELOCK_SECS = 172_800` in `lib.rs`):

1. **Propose** with `propose_params`, `propose_admin`, `propose_pauser`, `propose_fee_recipient`, or
   `propose_domain`. Requires `ADMIN`'s auth. Records the change and an `eta` 48 hours out.
2. **Commit** with `commit_params`, `accept_admin` (requires the *new* admin's own auth, not the old
   admin's), `commit_pauser`, `commit_fee_recipient`, or `commit_domain`. Fails if called before
   `eta`.

`cancel_pending` lets `ADMIN` or `PAUSER` withdraw every pending proposal before it commits.
`tighten_params` and `tighten_domain` are the exceptions: they can only make limits *stricter*
(a lower `max_transfer`, a higher `min_transfer`, a lower `fee_bps`, `min_fee` or `account_fee`, a lower
forward-fee cap, forwarding off, etc.), never looser, so they skip the delay. A lower fee counts as stricter because it can only cost the sender less, which is what
the timelock protects. `remove_domain` is instant for the same reason.

**Pausing takes effect at once.** `pause(caller)` checks that `caller` is `ADMIN` or `PAUSER` and applies in
the same transaction. Everything else that is not a tightening, `unpause` included, needs `ADMIN`, and a
parameter change also waits the full 48 hours.

## Why two speeds

The contract takes fees and has had no external audit ([`SECURITY.md`](../SECURITY.md)). If something looks
wrong, it has to stop at once. For any other change, 48 hours gives users and maintainers time to notice
and react.

## The EVM wrapper

`contracts/arc-evm/src/XebraCctpWrapper.sol`, the fee wrapper for transfers out of Arc, is governed
the same way: an admin and a pauser, instant pause and veto, 48 hours for anything that loosens. The
functions are the Soroban ones in camelCase (`pause`, `unpause`, `proposeParams`/`commitParams`,
`tightenParams`, `proposeDomain`/`commitDomain`, `tightenDomain`, `removeDomain`, `cancelPending`,
`proposeAdmin`/`acceptAdmin`, `proposePauser`/`commitPauser`,
`proposeFeeRecipient`/`commitFeeRecipient`, `withdrawFees`). Two differences follow from there being
no relay: a domain on its list is a domain Circle forwards to, so there is no `forward` switch, and
`removeDomain` is the kill switch for one chain. Its keys are EVM keys, separate from the Stellar
ones. Until `/admin` has an EVM section it is governed with `scripts/arc-wrapper-admin.sh`: `status`
reads, and every other command shows the call and asks for a typed `yes`.

## What this doesn't cover

The Convex backend (`apps/web/convex/`) and the app (`apps/web`) have no on-chain governance:
they are ordinary software, changed by pull requests and deploys. Transfers out of EVM chains
other than Arc, and the Arc routes that skip the wrapper, call Circle's contracts directly, so there is
no contract of ours there to govern. The relayer accounts that finish transfers into Stellar and Sui hold
their own small balances for network fees, and cannot choose who receives a transfer.
