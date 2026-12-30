# AGENTS.md

Instructions for coding agents and contributors working in this repository.

## How to run

Requires Node.js >= 22 and pnpm 9 (`corepack enable`). Run either command from the repository root.

### The testnet demo (Stellar Hacks: Full Orbit)

```bash
pnpm install && pnpm --filter "./packages/*" build && pnpm --filter @xebra/arrive dev
```

Open `http://localhost:3300` for the vault deposit and `http://localhost:3300/batch` for batch payments. It needs no environment variables, wallet or faucet, and moves only test money. See `apps/arrive/README.md`.

### The web app (mainnet)

```bash
pnpm install && cp .env.production.example .env.production && pnpm --filter "./packages/*" build && pnpm --filter @xebra/web dev
```

The web app starts on `http://localhost:3000`.

> **Mainnet warning:** the app points at mainnet. Browsing and quotes are read-only, but a signed transaction moves real USDC. Never sign with money you are not willing to move.

## Where things live

- `apps/web` (`@xebra/web`): the app, the public `/v1` API, the MCP server, and the Convex backend in `convex/`. See `apps/web/AGENTS.md`.
- `apps/arrive` (`@xebra/arrive`): the testnet demo of `contracts/stellar-arrival` and `contracts/stellar-batch-router`, with a deposit API and MCP server (port `3300`, no env file).
- `apps/docs` (`docs`): the Fumadocs documentation site (port `3200`). See `apps/docs/AGENTS.md`.
- `packages/sdk` (`@xebra/sdk`): the public TypeScript SDK (`core`, `build`, `intents`, `arrival`, OpenAPI).
- `packages/network-config`, `packages/cctp-client`, `packages/cctp-evm`, `packages/cctp-solana`: pinned mainnet constants and CCTP helpers used by `@xebra/web` and `@xebra/sdk`.
- `contracts/stellar-cctp-wrapper-v2`, `contracts/arc-evm`: the live fee wrappers on Stellar and Arc.
- `contracts/stellar-arrival`, `contracts/stellar-batch-router`: on testnet only. `contracts/sui-wrapper` is not published. `contracts/stellar-cctp-wrapper` (v1) is retired.
- `apps/api`, `apps/solver`, `apps/arbiter-service`, `apps/projector`, `apps/indexer-*`, `packages/intent-schema`, `packages/router-core`, `packages/chain-adapters`, `packages/arbiter-signer`, `packages/db`, `packages/event-bus`, `packages/observability`, `contracts/stellar-soroban`: the self-hosted container stack. Nothing deployed depends on it.

## Checks to run before opening a PR

Run these four checks from the repository root:

```bash
pnpm lint        # Biome lint and format check
pnpm typecheck   # TypeScript typecheck across workspace packages
pnpm test        # Vitest, cargo test, and forge test
pnpm check:env   # Env file hygiene and mainnet config validation
```

## Pull requests

- Open every PR against **`dev`**, not `main`.
- Keep changes focused on one issue and link it in the PR description.
- Never commit secrets, API keys, private keys, or internal notes. `.env.production.example` holds public mainnet constants only.
- Say so in the PR description if you touch fee math, CCTP message construction, pinned chain constants or a live contract.
