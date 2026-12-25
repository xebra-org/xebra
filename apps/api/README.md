Not deployed. Part of the intent-layer design.

# @xebra/api

A tRPC API over Postgres for the intent rail ([`docs/architecture.md`](../../docs/architecture.md) §8).
Nothing in `apps/web` calls it. The public API at `api.xebra.exchange` is a different one, in
`apps/web/app/v1`.

`quote.ts` decides between the CCTP and intent routes, `repositories.ts` holds every database query, and
`router.ts` validates input with zod and calls them.

## Endpoints

- `chains`: every known chain.
- `corridors`: the active pairs of source and destination chain.
- `quote({ sourceChain, destChain, destAsset })`: which rail a transfer takes, by the rule in
  `@xebra/router-core`.
- `intentStatus({ intentHash })`: an intent, and its claim if it has one.

## Run

```bash
DATABASE_URL=postgres://xebra:xebra@localhost:5432/xebra PORT=4000 pnpm dev
```

It has been run over HTTP against a real Postgres with a corridor, an asset and an intent in it.
`corridors`, `intentStatus` and both `quote` outcomes (`cctp-direct` for native USDC, `intent-swap` for
anything else) returned the right data.

The server uses `superjson`, because `IntentV2` carries dates and large numbers. `@trpc/client`'s
`httpBatchLink` handles that for you. In a raw HTTP call, wrap the input in `{"json": ...}`.
