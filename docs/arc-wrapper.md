# The Arc fee wrapper

Transfers out of Arc go through `XebraCctpWrapper.sol` ([`contracts/arc-evm`](../contracts/arc-evm/README.md)),
live on Arc mainnet at `0x11b30470DAE40B2Fc27b7AA90dc58e6B4fE9f4c3`. The address is recorded in
`deployments/mainnet.json` and pinned in `XEBRA_WRAPPERS`. The site and `/v1` use it when
`NEXT_PUBLIC_ARC_USE_WRAPPER=1`.

Who can change it, and how fast, is in [`GOVERNANCE.md`](./GOVERNANCE.md#the-evm-wrapper).

## State

Read from the chain and the live site on 2026-12-05. The refused destinations and the count of transfers
were checked again on 2026-12-25.

- **Contract.** Deployed 2026-10-14 23:52 UTC
  (`0x5a3855c72d0025f0e7848e538862abf4b4fb2888434e58db79379487e212719d`). Its code hash matches the record.
  It is not paused, and nothing is pending.
- **Fee.** 0.01% of the amount, and at least 0.01 USDC. Circle's delivery fee is paid out of it. When
  Circle's fee is the larger, the sender pays Circle's alone.
- **Limits.** 1 to 100 USDC per transfer. A Fast `maxFee` may exceed the delivery cap by 5 bps.
- **Mainnet use.** One transfer so far: 2.80 USDC from Arc to Base on 2026-11-13
  ([burn](https://explorer.arc.io/tx/0x1b5498defbccd39bf8aeafa44bd4b6906e2e3e89f3b3fbc25bb1791794a55d95),
  [delivery](https://basescan.org/tx/0xb9fb6e35e9300faa0a341a1f52d57de9102e313bc4f0d77f1238cd24a306c4f6)).
  The fee that day was 0.10: 0.046172 to Xebra and 0.053828 to Circle.

## Which routes use it

- **Listed:** Solana and 14 EVM chains.
- **Refused today:** Ethereum, Linea, Plume, EDGE, Cronos, Plasma and X Layer (CCTP domains 0, 11, 22, 28,
  32, 33 and 37). The site and `/v1/routes` offer them, but they are not on the wrapper's list, so a quote
  answers "Xebra's contract on Arc does not send to Ethereum yet." Nothing can be sent or lost on them.
- **Around it:** Arc to Stellar and Arc to Sui ([`arc-to-stellar-and-sui.md`](./arc-to-stellar-and-sui.md)),
  and Arc to Injective, Morph and Pharos, where the recipient claims. These call Circle directly, and
  Xebra's flat fee is a separate transfer.

**To add a destination,** the admin runs `propose-domain`, waits 48 hours, then runs `commit-domain`, both in
`scripts/arc-wrapper-admin.sh`. The wrapper holds one pending domain at a time, and its delivery cap cannot
exceed 2 USDC.

**To raise the 100 USDC limit,** use `scripts/arc-wrapper-admin.sh propose-params …` and wait 48 hours. The
plan is to keep it at 100 until a bug bounty has run.

## What has been proven

- The Foundry suite: unit and fuzz tests, and a deploy against Circle's real Arc testnet contracts in a fork.
- Five real transfers on Arc testnet on 2026-10-14, through `scripts/test-arc-wrapper-testnet.sh`. Base
  Sepolia, OP Sepolia, Arbitrum Sepolia and Avalanche Fuji each received 1.70 of 2 USDC. A new Solana devnet
  wallet received 2.70 of 3, and Circle opened its USDC account. Circle charged exactly the `maxFee` each time.

The testnet deployment (`0xEdf6867df28F6A5EdE4c3B701c9E9e5091FDef75`) still charges the old fee: 0.10%, and
at least 0.30 USDC. The burn cannot run in a local fork, because Arc's USDC moves through Arc-only
precompiles.

**Not confirmed:** whether the source is verified on Arc's block explorer. Sourcify has no match for the
address.

## Deploying one on another chain

1. Create two EVM keys for the admin and the pauser, **held by different people**, and an address for fees.
2. Fund a deployer. Arc cost about 0.083 USDC (4.14M gas at 20 gwei), and the script refuses to start with
   less than 0.2. The admin and pauser need a few cents each for their own calls.
3. Build the constants with `pnpm --filter @xebra/network-config build`. Then run
   `scripts/deploy-arc-wrapper.sh` with `NETWORK`, `ACCOUNT`, `ADMIN`, `PAUSER` and `FEE_RECIPIENT` set. It is
   a dry run until you also set `CONFIRM="deploy the arc wrapper to mainnet"`.
4. Pin the address in `packages/network-config/src/evm-chains.ts` and
   `packages/sdk/src/core/chains/evm.ts`. A test holds both to the deployment record. The address is never
   read from the environment, because a user approves it for the whole amount.
5. Verify the source on the block explorer.
6. Switch it on, send a small transfer of your own from the live site, and check the fee with
   `NETWORK=mainnet scripts/arc-wrapper-admin.sh status`.
