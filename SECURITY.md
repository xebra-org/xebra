# Security

Xebra moves real money on mainnet, between Stellar, Sui, Solana, Aptos, Arc and other EVM chains. **No
contract here has had an external audit.**

## Reporting

**Do not open a public GitHub issue for anything that could let someone take user funds or get past the
admin and pauser controls.** Report it privately, in either of these ways:

- GitHub: the repository's Security tab, then "Report a vulnerability".
- Email: egwomevan323@gmail.com.

Please include:

- which component it is in, and for a contract, which function;
- what has to be true first, and the exact calls or transactions that trigger it;
- what an attacker, or a faulty client, gains.

One person maintains this project, so there is no formal response time. A report that affects funds is
looked at first. If it is real, the first step is to pause the wrapper, which takes effect at once
([`docs/GOVERNANCE.md`](./docs/GOVERNANCE.md)). A bug bounty is planned and not yet published.

Other bugs, such as a display problem or a misleading error, belong in a
[GitHub issue](https://github.com/xebra-org/xebra/issues). See [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## Scope

| Component | Where | What it does |
|---|---|---|
| Stellar wrapper, v2 (`contracts/stellar-cctp-wrapper-v2`) | Stellar mainnet, `CCPVTWII2TW6VVSVA4JQ2KFHICGBG4QVAHPIGUPSIW3E4VNPUI4Y2WQR` | Takes Xebra's fee and hands the burn to Circle, in one transaction |
| Arc wrapper (`contracts/arc-evm`) | Arc mainnet, `0x11b30470DAE40B2Fc27b7AA90dc58e6B4fE9f4c3` | The same for transfers out of Arc. Here the user's USDC passes through the contract, within the transaction |
| App, `/v1` API and MCP server (`apps/web`) | [xebra.exchange](https://xebra.exchange/), [api.xebra.exchange](https://api.xebra.exchange/v1/openapi.json) | Build the transactions a wallet signs. Where Xebra has no contract, they call Circle's contracts, or the coin issuer's LayerZero contracts, directly |
| Relayers (server routes in `apps/web`) | Vercel | Submit the mint for transfers into Stellar and Sui, and pay the network fee |
| SDK (`packages/sdk`) | [`@xebra/sdk`](https://www.npmjs.com/package/@xebra/sdk) | Builds the same transactions for other apps |
| Convex backend (`apps/web/convex/`) | Convex | A rate counter, and API key hashes and limits. It holds no funds and no signing key |
| Stellar wrapper, v1 | `CCNWLGFMILJU476RZHDA2PSUH2WH3LIPERHS6BYPCRVDDYYNNUIKZMTJ` | Retired. The app no longer uses it, and it has been paused since 2026-11-25 |

Addresses are recorded in [`deployments/mainnet.json`](./deployments/mainnet.json).

The testnet contracts (`stellar-arrival`, `stellar-batch-router`) and the escrow contracts
(`XebraEscrow.sol`, `contracts/stellar-soroban`) hold no real money today. Bugs in them are still worth
reporting.

## What is most worth finding

- **On Stellar, anything that moves more than the fee.** The user is the `caller` on the burn, and the
  wrapper is meant to pull only its own share (`q.wrapper_take`). A bug that breaks this is the most
  serious kind there is.
- **On Arc, anything that lets USDC stay behind or be spent by someone else.** That includes leaving USDC
  in the wrapper beyond `accruedFees`, leaving Circle an allowance, burning more or less than
  `netBurned`, spending another sender's funds, or withdrawing more than the accrued fees.
- **A mint that is paid twice, redirected, or sent to the wrong chain or kind of address.**
- **Reaching `withdraw_fees`, a delayed admin change, or `pause` and `unpause` without the right
  signature.**
- **Making a user sign something other than what the page shows:** a larger `max_fee`, or a chain, token
  or recipient they did not choose. Where a route calls Circle or a coin issuer directly, the checks in
  `packages/sdk/src/core` and `packages/network-config` are the only guard.
- **Getting a relayer to pay for something it should not,** or to run out of funds cheaply.

The Stellar wrapper refuses a transfer above `max_transfer`, 10,000,000 USDC today.

## Keys

| Secret | What it can do |
|---|---|
| `ADMIN` and `PAUSER` contract keys | Change or pause the wrappers, within the limits in [`docs/GOVERNANCE.md`](./docs/GOVERNANCE.md). They are separate keys, so a stolen admin key can still be stopped |
| `SUI_STELLAR_RELAYER_SECRET`, `SUI_RELAYER_SECRET` | **Spend their own small balances of XLM and SUI**, which pay network fees. They cannot choose who receives a transfer: the burn already names them |
| `ADMIN_PASSWORD` | Opens the `/admin` page. Changes made there still need the admin or pauser wallet |
| `IRIS_BUDGET_SECRET`, `XEBRA_API_SECRET` | Guard the rate counter and the API keys. Neither can move money |

These live in Vercel's and Convex's encrypted settings, never in a committed file. The app never
reads a contract key: those changes are signed in a wallet.
