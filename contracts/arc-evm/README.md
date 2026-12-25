# @xebra/arc-evm

Two contracts:

- `XebraCctpWrapper.sol` takes Xebra's fee on transfers out of Arc. **It is live on Arc mainnet.**
- `XebraEscrow.sol` is the Arc side of an escrow design for Arc to Stellar. It is not deployed.

## Setup

```bash
forge install foundry-rs/forge-std OpenZeppelin/openzeppelin-contracts --no-git
```

`lib/` is not committed, so run this once per checkout. `--no-git` is needed because this folder is not a git
repository of its own.

## XebraCctpWrapper

The Solidity counterpart of `contracts/stellar-cctp-wrapper-v2`: the sender approves it and calls
`bridge`; it takes a fee that is the largest of its percentage, its floor and Circle's own fee, which
is paid out of it (0.01% and 0.01 USDC on mainnet as of 2026-12-05), and burns the rest through
Circle's `TokenMessengerV2` with the forwarding hook it builds itself. Same compile-time ceilings,
per-destination caps, sender's fee ceiling and deadline, and governance as the Soroban wrapper
([`docs/GOVERNANCE.md`](../../docs/GOVERNANCE.md)).

**One difference matters.** Circle's EVM contract burns from `msg.sender`, so the user's USDC passes through
this contract inside the transaction. The transaction reverts unless Circle's allowance is back to zero and
the contract holds at least its accrued fees.

```bash
forge test --match-contract XebraCctpWrapper            # unit and fuzz
ARC_TESTNET_RPC_URL=https://rpc.testnet.arc.io \
  forge test --match-contract Fork                      # deploys against Circle's Arc testnet contracts
```

The burn itself cannot run in a local fork: Arc's USDC moves through Arc-only precompiles. It is
proven on Arc testnet with real transfers instead:

```bash
../../scripts/deploy-arc-wrapper.sh                     # dry run by default; NETWORK=testnet|mainnet
PRIVATE_KEY_FILE=… DEST=base ../../scripts/test-arc-wrapper-testnet.sh
NETWORK=testnet ../../scripts/arc-wrapper-admin.sh status
```

Deployed on Arc mainnet at `0x11b30470DAE40B2Fc27b7AA90dc58e6B4fE9f4c3` (2026-10-14 23:52 UTC,
[`deployments/mainnet.json`](../../deployments/mainnet.json)) and on Arc testnet at
`0xEdf6867df28F6A5EdE4c3B701c9E9e5091FDef75` (2026-10-14,
[`deployments/testnet.json`](../../deployments/testnet.json)). The site and `/v1` send through the
mainnet one; its state, first mainnet transfer and the destinations it does not list yet are in
[`docs/go-live.md`](../../docs/go-live.md#turning-on-the-arc-wrapper). The testnet one still charges
the fee it was deployed with (0.10%, 0.30 USDC floor).

## XebraEscrow

The Arc side of the Arc to Stellar escrow, frozen at its first spec. An intent is signed with EIP-712, anyone
can claim or challenge it with a bond, and one arbiter settles disputes. Its states are
`Open→Claimed→Finalized`, `Open→Refunded` and `Claimed→Challenged→(Finalized|Refunded)`.

### Test

```bash
forge test -vv
```

27 tests, including both dispute outcomes (`resolve(claimValid: true/false)`), nonce replay,
expired-intent rejection, wrong-source-token rejection, exact-bond enforcement, and a fuzz check
that `requiredBond` never drops below the 25 USDC floor.

### Deploy

```bash
USDC_ADDRESS=0x... ARBITER_ADDRESS=0x... CHALLENGE_WINDOW_SECS=1800 \
  forge script script/DeployXebraEscrow.s.sol --rpc-url arc_testnet --broadcast
```
