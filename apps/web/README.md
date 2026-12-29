# @xebra/web

The Next.js app behind [xebra.exchange](https://xebra.exchange), deployed on Vercel. The root
[README](../../README.md) explains how a transfer works, and
[`docs/deploying.md`](../../docs/deploying.md) how the app is deployed.

## Pages

- `/`: the bridge. Each source has its own form in `components/bridge/`: Stellar, Solana, Aptos,
  Hyperliquid and the EVM chains. Sui's is in `app/sui/`. `coin-send-panel.tsx` sends the coins that go
  over LayerZero. Which routes are offered depends on the `NEXT_PUBLIC_*` switches in
  `.env.production.example`, and on the chains the Stellar wrapper has committed.
- `/claim`: finishes a transfer that was not delivered, from the user's own wallet.
- `/transfers`: the public record of transfers, and a receipt for each.
- `/admin`: the console for the Stellar wrapper ([`docs/admin-panel.md`](../../docs/admin-panel.md)).
- `/recover`: signs the rescue of a v1 burn that named a wallet instead of a token account.
  `scripts/recover-stranded-mint.mjs` builds the transactions.

## Server routes

- `app/v1/`: the public API, documented at [docs.xebra.exchange](https://docs.xebra.exchange/docs/api).
- `app/mcp/`: the MCP server ([`docs/mcp.md`](../../docs/mcp.md)).
- `app/api/`: what the pages need and a browser cannot do itself. That includes Circle's health check,
  delivery status, attestations, and the relayers that finish transfers into Stellar and Sui.
- `convex/`: the shared Iris rate counter, and API keys ([`convex/README.md`](./convex/README.md)).

Wallets connect through one modal in `components/wallet/`: Stellar Wallets Kit for Freighter, EIP-6963
for EVM wallets, and the Wallet Standard for Solana. The app does not use wagmi.

## Build

```bash
pnpm build
```

This writes to `.next-build`, so it cannot wipe the directory a running `next dev` serves from. Vercel runs
`build:vercel`, which writes `.next`. Both run `scripts/check-build-network.mjs` first, which refuses
anything but a coherent mainnet configuration.

## Run

From the repository root (one command; opens at **http://localhost:3000**):

```bash
pnpm install && cp .env.production.example .env.production && pnpm --filter "./packages/*" build && pnpm --filter @xebra/web dev
```

Or from `apps/web` once dependencies and workspace packages are built:

```bash
cp ../../.env.production.example ../../.env.production   # once; public mainnet constants
pnpm dev
```

This points at mainnet. Browsing and quotes are read-only, but a signed transaction moves real USDC.
