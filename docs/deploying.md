# Deploying

Xebra runs on two services, both with free tiers. **Vercel** serves the pages and the server routes.
**Convex** holds what the server instances share.

## What runs where

| | |
|---|---|
| Vercel | The app, the public `/v1` API, the MCP server, and the server routes the pages need |
| Convex | A counter that keeps calls to Circle's Iris API under its rate limit, the hashes of API keys, the request counts for their limits, and a cron that deletes old counts. It holds no funds and no signing key |

**Where Circle delivers, Xebra mints nothing.** Circle's Forwarding Service mints on the destination and
pays the gas ([`forwarding-wrapper.md`](./forwarding-wrapper.md)). If a delivery fails, the owner
finishes it at `/claim`.

**Circle does not deliver into Stellar or Sui.** Two accounts of ours finish those transfers from
Vercel's server routes, and **both need a small balance for network fees**: a Stellar account holding XLM
(`SUI_STELLAR_RELAYER_SECRET`) and a Sui address holding SUI (`SUI_RELAYER_SECRET`). The burn already
names who receives the USDC, so they only pay the fee. Costs and setup are in [`sui.md`](./sui.md).

### Why the counter is shared

Iris allows 40 requests per second and blocks a caller for five minutes above it. Vercel runs many
instances, so a count kept in one instance's memory does not bound the total. The counter lives in
Convex because its mutations are serializable: a read and a write in one transaction. If Convex is
unreachable, or `CONVEX_URL` or `IRIS_BUDGET_SECRET` is unset, each instance counts alone and the app
keeps working (`apps/web/lib/server/iris.ts`).

## Setup

### 1. Convex

```bash
pnpm --filter @xebra/cctp-client build   # convex bundles it from dist/
cd apps/web
npx convex dev                           # logs in, creates the project, rewrites convex/_generated/
```

`_generated/` is committed, and Convex rewrites it against your own deployment. `apps/web`'s
tsconfig excludes `convex/`, and the route handlers reach Convex by name through
`makeFunctionReference` (`lib/server/iris.ts`), so the Next.js build does not depend on having run
this.

Then set two secrets, each with the same value on the Convex deployment and in Vercel:

```bash
npx convex env set IRIS_BUDGET_SECRET "<long random string>"   # the Iris rate counter
npx convex env set XEBRA_API_SECRET "<another long random string>"   # API keys and their limits
```

`npx convex deploy` pushes to production. See [`apps/web/convex/README.md`](../apps/web/convex/README.md).

### 2. Vercel

Import the repo and set **Root Directory to `apps/web`**, with "include files outside the root
directory" enabled so the workspace packages resolve.

Leave `outputDirectory` out of `vercel.json`. Paths in it are relative to the root directory, so
`apps/web/.next` becomes `apps/web/apps/web/.next`. The build then succeeds and the deploy fails, with an
error about a missing output directory. Vercel's Next.js preset already looks in `.next`.

These public variables are written into the browser bundle at build time, so set them **before** the first
build. Copy them from `.env.production`:

```
NEXT_PUBLIC_NETWORK
NEXT_PUBLIC_SOROBAN_RPC_URL
NEXT_PUBLIC_HORIZON_URL
NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE
NEXT_PUBLIC_STELLAR_USDC_SAC_ADDRESS
NEXT_PUBLIC_STELLAR_TOKEN_MESSENGER_ADDRESS
NEXT_PUBLIC_SOLANA_CCTP_DOMAIN_ID
NEXT_PUBLIC_SOLANA_RPC_URL
NEXT_PUBLIC_SOLANA_USDC_MINT
NEXT_PUBLIC_STELLAR_CCTP_WRAPPER_CONTRACT_ID          # v2, `cctpWrapperV2` in deployments/mainnet.json
NEXT_PUBLIC_STELLAR_CCTP_WRAPPER_LEGACY_CONTRACT_ID   # optional: v1, read by /admin for its rent only
NEXT_PUBLIC_ARC_ENABLED                               # `1` offers Arc as a destination from Stellar
NEXT_PUBLIC_ARC_SENDS_TO                              # optional: where Arc may send, or `all`
NEXT_PUBLIC_ARC_RECEIVES_FROM                         # optional: EVM chains that may send into Arc
NEXT_PUBLIC_STELLAR_SENDS_TO                          # optional: EVM chains Stellar may send to, or `all`;
                                                      # each is offered once the wrapper commits its domain
NEXT_PUBLIC_ARC_USE_WRAPPER                           # optional: `1` sends through the pinned EVM wrapper
```

Server-side only:

| | |
|---|---|
| `CONVEX_URL` | The deployment URL from `npx convex deploy` |
| `IRIS_BUDGET_SECRET` | The same value as on Convex; a mismatch makes each instance count alone |
| `XEBRA_API_SECRET` | The same value as on Convex. Unset: no API key is recognised, and limits count per instance |
| `ADMIN_PASSWORD` | Gates `/admin`; unset or under 16 characters, `/admin` is a 404 ([`admin-panel.md`](./admin-panel.md)) |
| `ADMIN_ALLOWED_IPS` | Optional IP allowlist for `/admin` |
| `SUI_STELLAR_RELAYER_SECRET` | The Stellar account that finishes transfers into Stellar. Unset: Xebra does not finish them ([`sui.md`](./sui.md)) |
| `SUI_RELAYER_SECRET` | The Sui address that finishes transfers into Sui. Unset: the receiver finishes them at `/claim` ([`sui.md`](./sui.md)) |

### 3. Check it

```bash
BASE_URL=https://<your deployment> ./scripts/smoke-prod.sh
```

Read-only. Every line must be `ok`; the exit status is the number of failures. `the shared counter is
in use` proves Convex and Vercel agree on `IRIS_BUDGET_SECRET`. A `down` in the Circle lines is
Circle being unhealthy at that moment, not the app.

## What each plan costs

**Convex free:** 1M function calls and 20 GB-hours of action compute per month, 0.5 GB storage.
Convex is called once per Iris call our servers make, and the pre-flight and delivery routes cache
Circle's answers for seconds at a time. API requests are counted there too, and one cron deletes old
counts every minute.

**Vercel Pro, $20/month.** The reason is the terms, not the features. Vercel's fair-use guidelines restrict
Hobby to non-commercial, personal use, and charging a bridge fee is commercial. Hobby is fine while you
test with your own money: nothing here needs Vercel Cron, so everything works on it.

## Two build details

**`pnpm build` and `build:vercel` write to different folders.** Locally, `pnpm build` writes to
`.next-build`. If it wrote to `.next`, it would wipe the folder a running `next dev` serves from, and
every request would fail with `ENOENT: routes-manifest.json`. Vercel has no dev server to protect and
expects `.next`, so it runs `build:vercel`.

**`.env.production` is not in the repo**, although it holds no secret. When the file is missing,
`scripts/with-env.mjs` uses the environment if `NETWORK` or `NEXT_PUBLIC_NETWORK` is set, and fails if
neither is.

## If a forward fails

`/claim` completes a transfer from the user's own wallet. It fetches Circle's attestation, builds
the `receiveMessage` call for the destination named in the message, and has the user's wallet sign
and pay (Phantom on Solana, the browser's EVM wallet on Arc and the EVM chains). The receipt links to
it with the burn hash already filled in.

The payer does not have to be the recipient: `receiveMessage` mints to the address the burn named,
whoever submits it, so anyone can rescue someone else's stuck transfer. When a Solana recipient has no
USDC account yet, the page asks for their wallet address, because it cannot be worked out from the token
account the burn names. It checks the two match before anything is signed.

Three server routes exist for it, all because the browser cannot do the work directly:
`/api/attestation` keeps the Iris URL out of the bundle, `/api/reattest` asks Circle to re-sign a Fast
message whose attestation expired, and `/api/solana-rpc` is a method-restricted pass-through, because
Solana's public RPC answers the CORS preflight with 200 and then **403s the actual POST** whenever an
`Origin` header is present.

## Search engines and assistants

The site is https://xebra.exchange. `xebra-sandy.vercel.app` and `www.xebra.exchange` redirect to it;
set both redirects to **308 (permanent)** in Vercel → Domains, since a 307 tells search engines the move
is temporary. The canonical address is pinned in `apps/web/lib/site.ts`, not read from the environment.

What it serves for them, all built from the documents in `apps/web/lib/seo/docs.ts`:

- The written pages (`/how-it-works`, `/fees`, `/routes`, `/security`, `/faq`, `/claim`) and one page per
  live route (`/bridge/stellar-to-solana`…). Stellar routes appear when the wrapper commits their
  domain; the sitemap and `llms.txt` are re-read hourly, route pages and their Markdown daily.
- Each page's Markdown at `<page>.md` (`/index.md` for the home page), `/llms.txt` and
  `/llms-full.txt`, for assistants.
- `/robots.txt` (AI crawlers named and allowed; previews closed), `/sitemap.xml`, a canonical URL,
  link-preview image (`/og/...`, drawn on first request and cached) and JSON-LD on every page.

Only a build with `VERCEL_ENV=production` is indexable. Once per new domain: verify it in Google Search
Console and Bing Webmaster Tools (a DNS TXT record) and submit `https://xebra.exchange/sitemap.xml`. When a
fee or limit changes on the contracts, update `apps/web/lib/seo/facts.ts` (its test compares it with
`deployments/mainnet.json`) and `CONTENT_UPDATED` in `lib/site.ts`.

## Watching it

Watch the Stellar wrapper's storage, the relayer and fee accounts, Circle, and the deployment itself:

- **The Stellar wrapper's storage.** Keep it above 30 days, or USDC sends from Stellar stop. See
  [Renewing the wrapper's storage](#renewing-the-wrappers-storage).
- **The Stellar fee account.** It needs a trustline for every coin Xebra sends from Stellar. Without one, a
  send of that coin is refused before anything is signed.

- **Relayer balances.** Nothing in this repo alerts when the XLM or SUI float runs low. Check both
  accounts and top them up: with an empty one, transfers into that chain wait until someone claims them.
- `scripts/smoke-prod.sh` exits non-zero on any failed check, so it can gate a deploy or run on a
  schedule.
- `GET /api/circle-health?dest=solana` is the endpoint for an uptime monitor. It answers 200 with
  `status` of `ok`, `degraded` or `down` in the body, so the monitor has to match on the body.

### Renewing the wrapper's storage

Stellar charges rent for a contract's storage. The wrapper renews its own when fewer than 30 days are
left, up to 180 days, and **the next person to send pays for all of it**: about 80 XLM on 2026-12-25,
when a normal send cost about 0.003. The app and API now refuse a send whose network fee is above 1 XLM,
so a missed renewal stops USDC sends from Stellar until someone renews it.

It was last renewed on 2026-12-25, to 60 days. **Renew it again before 2027-01-22.** `/admin` shows the
days left.

Anyone can renew it, and no admin key is needed. It costs about 0.5 XLM for each day added: from 28 days
to 60 cost 16.8 XLM. The contract and its code are renewed separately, so run this twice, once with each
of the last two options. `1036800` ledgers is 60 days.

```bash
stellar contract extend --ledgers-to-extend 1036800 --source-account <your identity> \
  --rpc-url https://mainnet.sorobanrpc.com \
  --network-passphrase "Public Global Stellar Network ; September 2015" \
  --id CCPVTWII2TW6VVSVA4JQ2KFHICGBG4QVAHPIGUPSIW3E4VNPUI4Y2WQR
  # then again with, in place of --id:
  # --wasm-hash b5227c305b916c80a81d675dd8fbd8103e7d62e91c501e044ec93e365e686cd8
```

These commands sign and spend XLM. Add `--build-only` to see the transaction without sending it.

## Route notes

Arc → Base went through on mainnet on 2026-10-15: 0.78 USDC delivered as 0.72577 in 237 seconds,
Circle's `feeExecuted` equal to `maxFee` (forward tx `0xcfd8f187…7563`). The other routes between Arc
and the EVM chains were proven on testnet on 2026-10-14. Out of Arc they now go through the EVM fee
wrapper (`NEXT_PUBLIC_ARC_USE_WRAPPER=1`; the destinations it does not list are refused,
[`arc-wrapper.md`](./arc-wrapper.md#which-routes-use-it)). EVM chains → Arc is switched on by `NEXT_PUBLIC_ARC_RECEIVES_FROM` (a chain list or `all`;
unset means none, and it was unset in production until 2026-11-28). It needs no other change: the
burn goes straight to Circle on the source chain with the forwarding hook, Circle delivers on Arc
(domain 26) and keeps its fee out of the burn, and Xebra's flat fee (0.01% plus 0.01 USDC) is a
plain USDC transfer to `NEXT_PUBLIC_XEBRA_FEE_ADDRESS_EVM` right after it, as on the mesh. Fast is
offered from every chain Circle runs it on. `apps/web/lib/api/evm-to-arc.test.ts` holds the route
count, the price and the burn.

Stellar sends USDC to Arbitrum, Base, Monad, OP Mainnet and Polygon as well as Arc (2026-12-24). Each
further EVM chain waits on the wrapper, one 48-hour proposal per chain
([`admin-panel.md`](./admin-panel.md#adding-a-chain)). Production is built with
`NEXT_PUBLIC_STELLAR_SENDS_TO=all`, so each chain appears on the page as its commit lands.

## The public transfers record

`/transfers` and `/api/transfers-record` show every transfer Xebra can prove on chain. The
`transfers record` workflow reads what is new from the chains and commits `transfers.json` to the
`proof-data` branch; the site reads that file and caches it for ten minutes. The site itself reads no
chain for this: doing so on a 20-minute timer used up the hosting plan's function CPU.

The workflow asks to run three times an hour, but GitHub runs scheduled jobs late, often hours
apart. Optional repository variables `XEBRA_FEE_ADDRESS_EVM`, `_SOLANA`, `_SUI`, `_APTOS` name the
fee addresses; without them it reads the live site's.

Stellar's public RPC keeps about seven days of events, so a longer gap loses rows nobody can read
afterwards. To check the job, look at the workflow's runs, or at `updatedAt` in
`/api/transfers-record`. GitHub switches a schedule off after 60 days without repository activity.
