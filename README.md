<p align="center">
  <img src="apps/web/public/icon.svg" alt="Xebra" width="96" height="96">
</p>

<h1 align="center">Xebra</h1>

<p align="center">
  <a href="https://xebra.exchange">App</a> ·
  <a href="https://docs.xebra.exchange">Docs</a> ·
  <a href="https://docs.xebra.exchange/docs/api">API</a> ·
  <a href="https://www.npmjs.com/package/@xebra/sdk">SDK</a> ·
  <a href="https://x.com/xebra_exchange">X</a>
</p>

<img src="film/xebra-film.webp" alt="The Xebra film: a user signs once on Stellar, Circle attests the burn, the relay pays the SOL, and USDC lands on Solana." width="100%">

<sub>The 67-second film, looping. [Full quality, 1080p](film/xebra-film.mp4). It shows the first
version, where a relay paid for the mint; Circle's Forwarding Service does that now.</sub>

**Move USDC between Stellar, Sui, Solana, Aptos, Arc and EVM chains** such as Ethereum, Base, Arbitrum,
Polygon and Monad. Circle burns the USDC on one chain and mints it on the other through its CCTP
protocol, so there is no wrapped token and no pool.

USDT0, PYUSD, USDe and sUSDe also move between Stellar and some EVM chains, over LayerZero
([guide](https://docs.xebra.exchange/docs/guides/send-other-stablecoins)).

The app is live at [xebra.exchange](https://xebra.exchange), on **mainnet only**. Every route it offers
right now is listed at [xebra.exchange/routes](https://xebra.exchange/routes).

Developers and AI agents can use the [API](https://api.xebra.exchange/v1/openapi.json), the
[`@xebra/sdk`](https://www.npmjs.com/package/@xebra/sdk) package, the
[MCP server](https://xebra.exchange/mcp) or [`llms.txt`](https://xebra.exchange/llms.txt). The API and SDK
return unsigned transactions, and the MCP server returns a link for a person to approve. Xebra never
holds a user's key.

**Who it is for:** people who hold USDC on one chain and need it on another, and the wallets, apps and AI
agents that want to offer that to them.

## New for Stellar Hacks: Full Orbit

Everything here was built after 14 December 2026, except where the tables say otherwise. Xebra itself,
the USDC bridge, is older. The `pre-hackathon` and `hackathon-submission` tags in this repo are from a
different event, in November.

It is for people whose USDC is on another chain and who want it in a Stellar vault with no separate
deposit to make, for wallets that want to offer that, and for anyone who pays several people on
different chains.

| What | Try it | Where it runs |
|---|---|---|
| **Arrive in the vault.** USDC sent from another chain is minted on Stellar and deposited into a vault in one transaction, or nothing happens. | [xebra.exchange/arrive](https://xebra.exchange/arrive), or `/` when you run it | Stellar and Arc testnets |
| **Pay five people on five chains with one signature.** If one payment cannot go, none do. | [xebra.exchange/arrive/batch](https://xebra.exchange/arrive/batch), or `/batch` | Stellar testnet and five others |
| **A deposit API and MCP server**, so any wallet or assistant can offer the first one. It never holds a key. | `/v1`, `/mcp` | with the page |
| **More coins on the live site**, over LayerZero: USDT0 between Stellar and 11 EVM chains, and three others with Ethereum. | [xebra.exchange](https://xebra.exchange) | mainnet, real money |

### How to run

You need Node.js 22 or later and pnpm 9. One command, from the repository root, starts the first three.
There are no environment variables to set, and you need no wallet or faucet: the page gets its own test
money.

```bash
pnpm install && pnpm --filter "./packages/*" build && pnpm --filter @xebra/arrive dev
```

Open <http://localhost:3300>. [`apps/arrive`](./apps/arrive/README.md) explains what each button does,
the API, and what is simulated. To run the live bridge instead, see [Getting started](#getting-started).

### Contracts and transactions

| Contract | Stellar testnet |
|---|---|
| Arrival ([source, and a proof for each failure](./contracts/stellar-arrival/README.md)) | [`CDYMC2SR…KJMPS`](https://stellar.expert/explorer/testnet/contract/CDYMC2SRSPGUFITWC2GSQUG7YXYJDKX2NPCXRZPWUV7VJHTLUATKJMPS) |
| Batch router ([source](./contracts/stellar-batch-router/README.md); the contract is from November, its page is new) | [`CC7ZLBD5…FYIS5`](https://stellar.expert/explorer/testnet/contract/CC7ZLBD534WFN7RZRWAAIA6SR5JYX26IANGWQIEPITCTRJPB3P3FYIS5) |

See [a deposit](https://stellar.expert/explorer/testnet/tx/df4f86a5ebbd59d2b8e1056363d76d1e3e2377f0e74955c5be5f452a0f4a5893)
and [a batch of five](https://stellar.expert/explorer/testnet/tx/c31599c70bb728d0c969ff65c2401339716eda9d42777680943adca503e70fe1)
on Stellar's testnet explorer.

**Not finished:** neither contract is audited or on mainnet. The demo vault is DeFindex's own code with
no strategy behind it, so it earns nothing.

## How a transfer works

From Stellar, a user connects a wallet, enters an amount and an address on the destination chain, and
signs once. In that one transaction, Xebra's wrapper contract takes its fee and hands the rest to
Circle to burn. Circle attests the burn. Its Forwarding Service then mints on the destination, pays the
gas there, and takes its delivery fee out of Xebra's fee.

```mermaid
flowchart LR
  subgraph stellar["Stellar"]
    direction TB
    user["User signs once"]
    wrapper["XebraCctpWrapper.bridge()"]
    fees["Fee accrual<br/>reachable only by withdraw_fees"]
    burn["TokenMessengerMinter<br/>deposit_for_burn"]
  end

  subgraph circle["Circle"]
    iris["Iris attestation"]
    forwarder["Forwarding Service"]
  end

  subgraph solana["Solana"]
    direction TB
    receive["receiveMessage"]
    minted["USDC minted to<br/>the named address"]
  end

  claim["/claim, from the user's own wallet"]

  user --> wrapper
  wrapper -- "fee" --> fees
  wrapper -- "net" --> burn
  burn --> iris
  iris --> forwarder
  forwarder -- "pays the gas" --> receive
  receive --> minted
  claim -. "if the forward fails" .-> receive
```

The diagram shows Stellar to Solana. Two things keep the money safe when something goes wrong:

- **Anyone can finish a transfer, and nobody can redirect it.** The burn names who receives the USDC and
  leaves `destination_caller` at zero, so whoever submits Circle's attestation, the USDC reaches that
  address. If a delivery fails, or Xebra disappears, the user can finish it at
  [`/claim`](https://xebra.exchange/claim).
- **On Stellar, the wrapper never holds the user's USDC.** The user is the `caller` on the burn, so the
  USDC goes from the user straight to Circle, on the terms they signed. If any step fails, the whole
  transaction is undone. An admin cannot redirect a burn, and `withdraw_fees` can reach only the fees.

[The wrapper's README](./contracts/stellar-cctp-wrapper/README.md) explains both in detail.

Other sources differ in who takes the fee and who delivers:

- **From Arc,** the user approves Xebra's EVM fee wrapper, which takes the fee and burns the rest in one
  transaction. The USDC does pass through that contract, within the transaction, because Circle's EVM
  contract burns from its caller ([`SECURITY.md`](./SECURITY.md)).
- **Into Stellar and Sui,** Circle does not deliver. Xebra's relayers submit the mint and pay the network
  fee, and the user can do it at `/claim` if they do not.

## Status

*Checked on 2026-12-25 against [`/v1/routes`](https://api.xebra.exchange/v1/routes) and
[`deployments/mainnet.json`](./deployments/mainnet.json). No contract here has had an external audit.*

| | |
|---|---|
| Routes | **713**, of which **706 carry USDC**, from 29 source chains to 28 destination chains |
| Other stablecoins | **22 routes** between Stellar and 11 EVM chains. USDT0 runs on all of them; PYUSD, USDe and sUSDe run with Ethereum only |
| USDC out of Stellar | **8 destinations:** Arbitrum, Arc, Base, Monad, OP Mainnet, Polygon, Solana and Sui |
| USDC into Stellar | **28 sources:** Sui, Solana, Aptos, Arc and 24 EVM chains |
| Sui | **24 destinations** and **26 sources** |
| Arc | **27 destinations** and **4 sources** (Aptos, Solana, Stellar and Sui). [Some destinations are refused today](#routes-around-arc) |
| Stellar wrapper (v2) | Live on mainnet at `CCPVTWII2TW6VVSVA4JQ2KFHICGBG4QVAHPIGUPSIW3E4VNPUI4Y2WQR`. v1 (`CCNWLGFM…`) is retired. One early v1 transfer can never be recovered: [the lost dollar](./writeups/01-the-lost-dollar.md) |
| Arc fee wrapper | Live on mainnet at `0x11b30470DAE40B2Fc27b7AA90dc58e6B4fE9f4c3`, with 15 destinations |

### Routes around Arc

- **Through the fee wrapper:** the 15 destinations it lists. The contract enforces Xebra's fee, a cap per
  destination and a 48-hour delay on changes.
- **Listed but refused today:** Ethereum, Linea, Plume, EDGE, Cronos, Plasma and X Layer. They are not on
  the wrapper's list yet ([`docs/arc-wrapper.md`](./docs/arc-wrapper.md#which-routes-use-it)).
- **Around the wrapper:** Injective, Morph and Pharos, where Circle does not deliver, so the receiver
  claims; and Stellar and Sui, which Xebra's relayers finish.
- **Into Arc from EVM chains:** built, and switched off. `NEXT_PUBLIC_ARC_RECEIVES_FROM` turns it on.

### Stellar to the EVM chains

The wrapper sends USDC only to chains whose CCTP domain it has committed. Adding one needs no new
contract: propose the domain in `/admin`, wait 48 hours, commit it. The wrapper holds one pending
domain at a time. The page offers a chain once it is committed and named in
`NEXT_PUBLIC_STELLAR_SENDS_TO`. `pnpm check:evm` compares every chain's constants with the live chains.

## Contracts not on mainnet

These are built and tested, but no mainnet transfer uses them.

| Contract | What it does | Where it is |
|---|---|---|
| [`stellar-arrival`](./contracts/stellar-arrival/README.md) | Mints USDC burned on another chain and deposits it into a vault in the same transaction. If the deposit fails, the mint is cancelled too, and the burn can be submitted again | Stellar testnet. Real burns from Arc testnet, refusals and an attack included, are [listed with their transactions](./contracts/stellar-arrival/README.md#proof-on-testnet-21-december-2026). How it works: [Arrive and act](https://docs.xebra.exchange/docs/concepts/arrive-and-act) |
| [`stellar-batch-router`](./contracts/stellar-batch-router/README.md) | Sends up to 5 transfers out of Stellar with one signature. If one fails, none go | Stellar testnet |
| [`sui-wrapper`](./contracts/sui-wrapper/README.md) | Takes Xebra's fee on transfers that start on Sui | Not published on any network |

## Into NEAR Intents

Xebra can carry the USDC leg of a NEAR Intents swap from chains that 1Click does not quote, such as
Stellar and Arc. Circle mints native USDC into the deposit address 1Click issues, and NEAR Intents takes
it from there. The user signs once on the source chain, and nothing changes on the NEAR Intents side.

- [`/near-intents`](https://xebra.exchange/near-intents) prices both paths side by side and follows each
  leg to delivery.
- [`@xebra/sdk/intents`](packages/sdk/src/intents/index.ts) has `createIntentsRouter`
  (`isRouteAvailable`, `buildDeposit`), `intentsAccountFor`, and `createRebalancer` for market makers.
- The [integration guide](https://docs.xebra.exchange/docs/guides/near-intents) covers the steps, and
  [the evidence page](apps/docs/content/docs/concepts/evidence.mdx) has the numbers.

The first mainnet runs were Stellar to NEAR on 2026-11-12, in 36 seconds
([burn](https://stellar.expert/explorer/public/tx/95efc874f62ed85b928c4886cdc943a0083594881e02c2916026b7bb4ced842b),
[delivery](https://nearblocks.io/txns/Hv1xrVs5PLQvLPBm2CwR3kzbPirW1hK4Xd9KuoVzVAg7)), and Arc to NEAR on
2026-11-13, in 30 seconds
([burn](https://explorer.arc.io/tx/0x1b5498defbccd39bf8aeafa44bd4b6906e2e3e89f3b3fbc25bb1791794a55d95),
[delivery](https://nearblocks.io/txns/F1kAhHaHeLHKh7QBGJ77zvAfLrKohkRcR9XLrhGN3WQY)).

## Getting started

> **Mainnet warning:** the app points at mainnet. Browsing and quotes are read-only, but a signed
> transaction moves real USDC. Don't sign with money you are not willing to move.

You need Node.js 22 or later and pnpm 9. From the repository root:

```bash
pnpm install && cp .env.production.example .env.production && pnpm --filter "./packages/*" build && pnpm --filter @xebra/web dev
```

The app opens at <http://localhost:3000>. `.env.production.example` holds public mainnet constants and
never a secret.

The app runs without Convex, but each instance then counts its own calls to Circle's API. To share one
counter, use a Convex deployment of your own:

```bash
pnpm --filter @xebra/cctp-client build   # Convex bundles it from dist/
cd apps/web && npx convex dev
```

### Commands

| Command | What it does |
|---|---|
| `pnpm lint` / `pnpm lint:fix` | Runs Biome over the whole repo |
| `pnpm typecheck` | Typechecks every workspace package |
| `pnpm test` | Runs Vitest, `cargo test` and `forge test` |
| `pnpm test:contracts` | Runs `cargo test` and `forge test` only |
| `pnpm check:env` | Looks for secrets in env files, and checks the config is coherent |
| `pnpm check:cctp` | Compares our CCTP interface with Circle's live mainnet contract |
| `pnpm check:arc` / `pnpm check:evm` | Compares the Arc and EVM route constants with the live chains |
| `pnpm build` | Builds everything. `apps/web` writes to `.next-build`, so it cannot wipe a running `next dev` |

CI runs lint, typecheck, the tests, the web and docs builds, a link check, browser and accessibility
checks, and the contract tests on every push. Foundry's dependencies are not in the repo: see
[`contracts/arc-evm`](./contracts/arc-evm/README.md#setup).

## Repo layout

What is deployed:

```
apps/web/                    the app, the /v1 API and the MCP server (Next.js on Vercel)
  convex/                      the shared Iris rate counter, and API key hashes and limits
apps/docs/                   docs.xebra.exchange (Fumadocs)
packages/
  sdk/                         @xebra/sdk on npm: API client, transaction builders, NEAR Intents router
  network-config/              pinned mainnet constants, and a validator that refuses an incoherent mix
  cctp-client/                 Iris client, rate budget, Circle pre-flight, delivery state
  cctp-evm/                    EVM calldata for the burn, the claim and the fee wrapper
  cctp-solana/                 the receiveMessage instruction, for /claim
  observability/               OpenTelemetry traces and metrics
contracts/
  stellar-cctp-wrapper-v2/     the live Stellar fee wrapper (84 tests)
  arc-evm/                     the live Arc fee wrapper (44 tests), and an escrow that is not deployed
  stellar-cctp-wrapper/        v1, retired (41 tests)
```

Built, and not on mainnet ([what each contract does](#contracts-not-on-mainnet)):

```
apps/arrive/                     the testnet demo: vault deposits, batch payments, a deposit API and MCP server
contracts/stellar-arrival/       the arrival contract, its DeFindex adapter and a mock vault (56 tests)
contracts/stellar-batch-router/  several transfers in one signature (16 tests)
contracts/sui-wrapper/           a Move fee package for Sui, not published
```

The self-hosted container stack, for an Arc to Stellar intent and escrow design. It builds and is
tested in CI. Nothing deployed depends on it:

```
apps/            api · solver · arbiter-service · projector · indexer-{arc,stellar,solana}
packages/        intent-schema · router-core · chain-adapters · arbiter-signer · db · event-bus
contracts/       arc-evm (XebraEscrow.sol, 27 tests) · stellar-soroban (14 tests)
infra/terraform  ECS Fargate, RDS, ElastiCache, Redpanda, KMS
docker-compose.yml  anvil, Stellar quickstart, solana-test-validator, Postgres, Redis, Redpanda
```

Everything else:

```
deployments/     contract addresses and settings, per network
scripts/         deploys, checks against the live chains, and recovery tools; each explains itself at the top
docs/            how it is deployed, governed and designed
writeups/        what went wrong on the way to mainnet, one post per incident
evidence/        the raw record behind the evidence page
film/            the film above
```

## Deployment

**Vercel** serves the pages and the server routes. **Convex** holds what they share: the counter that
keeps calls to Circle's API under its rate limit, and the hashes and limits of API keys.

The server holds two funded keys, one for Stellar (`SUI_STELLAR_RELAYER_SECRET`) and one for Sui
(`SUI_RELAYER_SECRET`). They pay the network fee to finish transfers into those chains. The burn fixes
who receives the USDC, so neither key can redirect it. Without one, transfers into that chain are
finished at `/claim`.

Before anyone signs, the page asks `/api/circle-health`, and it will not start a transfer while Circle's
fee quote or attestation keys look unhealthy. [`docs/deploying.md`](./docs/deploying.md) has the setup,
the variables, the costs and what to watch.

Every page also has a Markdown copy at `<page>.md` for search engines and assistants, with an index at
[`/llms.txt`](https://xebra.exchange/llms.txt) and everything in one file at
[`/llms-full.txt`](https://xebra.exchange/llms-full.txt).

## Docs

| | |
|---|---|
| [`docs/deploying.md`](./docs/deploying.md) | Setup on Vercel and Convex, variables, costs, and what to watch |
| [`docs/environments.md`](./docs/environments.md) | The mainnet-only config, what it enforces, and secrets |
| [`docs/admin-panel.md`](./docs/admin-panel.md) | `/admin`: reading and changing the Stellar wrapper from a wallet |
| [`docs/GOVERNANCE.md`](./docs/GOVERNANCE.md) | The admin and pauser roles, and the 48-hour delay |
| [`docs/forwarding-wrapper.md`](./docs/forwarding-wrapper.md) | How the Stellar wrapper was designed, and what was measured |
| [`docs/sui.md`](./docs/sui.md) | Sui routes and the relayers |
| [`docs/roadmap.md`](./docs/roadmap.md) | What comes after USDC |
| [`docs/architecture.md`](./docs/architecture.md) | The original intent design. It describes the self-hosted stack, not what is deployed |
| [`docs/README.md`](./docs/README.md) | Every other document in `docs/`, and which are current |
| [`writeups/`](./writeups/README.md) | What went wrong on the way to mainnet |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md) | Setup, checks before a pull request, and scope |
| [`SECURITY.md`](./SECURITY.md) | What is in scope, and how to report a problem privately |

## Reach us

| For | Where |
|---|---|
| News and quick questions | [@xebra_exchange on X](https://x.com/xebra_exchange) |
| Partnerships, integrations, press | [partners@xebra.exchange](mailto:partners@xebra.exchange) |
| Bugs and feature requests | [GitHub issues](https://github.com/xebra-org/xebra/issues) |
| Anything that could put funds at risk | Privately, as [`SECURITY.md`](./SECURITY.md) describes |

## License

[Apache 2.0](./LICENSE).
