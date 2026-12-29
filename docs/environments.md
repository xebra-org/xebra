# Environment

The app runs on **mainnet only**. The testnet and local presets were removed, because each one was another
set of addresses that could be mixed into the first.

| File | Tracked? | Purpose |
|---|---|---|
| `.env.production.example` | yes | Template carrying the real (public) mainnet constants |
| `.env.production` | **no** | Your local copy, git-ignored |

First run:

```bash
cp .env.production.example .env.production
```

The constants the app trusts live in `packages/network-config`, typed and validated. The env file only
feeds `NEXT_PUBLIC_*` values into the build.

Neither file holds a secret, and `scripts/check-env-files.sh` scans both. `.env.production` stays out of
git anyway, so that nobody adds a secret to a committed file later.

```bash
pnpm dev      # mainnet
pnpm build    # mainnet
pnpm check:env
pnpm check:cctp
pnpm check:arc
pnpm check:evm
```

`pnpm dev` points the app at mainnet. Browsing and quotes are read-only, but a signed transaction moves
real USDC.

## Why this exists

The network used to be set by about 20 separate strings that nothing checked against each other. That
caused two problems:

1. **Incoherent mixes started cleanly.** A mainnet Soroban RPC paired with a testnet network
   passphrase parsed, booted, and would have signed against the wrong network.
2. **Missing variables produced working testnet builds.** `apps/web` defaulted to anvil chain
   id `9001`, `http://localhost:8545`, and the Stellar *testnet* passphrase. One missing build argument
   produced a working site on the wrong chain, and because `NEXT_PUBLIC_*` values are fixed at build time,
   nothing could correct it afterwards.

`packages/network-config` replaces both with a single pinned mainnet preset plus a validator
that refuses to boot on an incoherent mix. Every address in it was read from the live chain,
not from documentation.

## What is enforced

`packages/network-config` rejects, with every problem reported at once:

- `NETWORK` missing. **There is no default.**
- `NETWORK` set to anything but `mainnet` (a stale `NETWORK=testnet` fails loudly).
- A network passphrase that is not the mainnet one.
- Any endpoint containing `testnet`, `devnet`, `sandbox`, `localhost`, `127.0.0.1`, `0.0.0.0`.
- An overridden Circle contract address (they are pinned).
- A wrong CCTP domain id (Stellar 27, Solana 5, Arc 26), or an Arc chain id other than 5042.
- Anything but production Iris. Against the sandbox, a burn stays "pending" for ever.
- Any empty CCTP address.

Legitimate overrides (a paid RPC endpoint, say) are allowed and recorded in `overrides`,
which `describeNetworkConfig()` prints in the startup log line.

## Never index `process.env` in client code

Webpack's `NEXT_PUBLIC_*` substitution is **purely textual**. It fires only for a literal
member expression:

```ts
process.env.NEXT_PUBLIC_NETWORK   // ✅ replaced with a string constant at compile time
process.env[name]                 // ❌ undefined in the browser, works fine on the server
```

A dynamic lookup cannot be replaced at build time, so in the **browser** it reads an empty `process.env`
and returns `undefined`. The same code works on the server, which makes the bug confusing: the variable is
set, the server sees it, and only the browser fails.

It happened here. `apps/web/lib/env.ts` had a `required(name)` helper that read `process.env[name]`, and the
browser reported `NEXT_PUBLIC_NETWORK is not set` while the value was set.

The file now declares every variable once in a literal `RAW` table.
`scripts/check-env-files.sh` fails on any dynamic `process.env[...]` in client-bundled code.

The build check in `apps/web/scripts/check-build-network.mjs` runs in plain Node before the bundler, so it
is not affected by this.

## Verification

```bash
pnpm check:env     # no secrets, correct tracking, coherent, client-bundle hygiene
pnpm check:cctp    # our trait vs the live mainnet Circle contract
pnpm check:arc     # every Arc constant vs the live chains
pnpm check:evm     # every Arc <-> EVM and Stellar -> EVM route constant vs the live chains
```

`check-env-files.sh` blocks secret-shaped keys (`*SECRET*`, `*PRIVATE_KEY*`, `*KEYPAIR*`,
`*_TOKEN`, Stellar `S...` seeds, `user:pass@host` URLs) from both files. `TOKEN` is matched only at the end
of a name, so that `STELLAR_TOKEN_MESSENGER_ADDRESS` is not flagged.

## Secrets

Never put one in these files. The deployed app reads five:

| Secret | Where | What it can do |
|---|---|---|
| `SUI_STELLAR_RELAYER_SECRET` | Vercel | Spends its own XLM to finish transfers into Stellar |
| `SUI_RELAYER_SECRET` | Vercel | Spends its own SUI to finish transfers into Sui |
| `IRIS_BUDGET_SECRET` | Vercel and Convex, the same value | Guards the Iris rate counter |
| `XEBRA_API_SECRET` | Vercel and Convex, the same value | Guards API keys and their limits |
| `ADMIN_PASSWORD` | Vercel | Opens `/admin`. Changes made there still need the admin or pauser wallet |

The two relayer keys can spend only their own small balances. The burn names who receives the USDC, so
neither can redirect a transfer. None of the five may ever be a `NEXT_PUBLIC_*` variable, and
`check-env-files.sh` blocks `*SECRET*` and `*PASSWORD*` from both env files. `CONVEX_URL` is set in
Vercel too, and is not a secret. See [`deploying.md`](./deploying.md).

The self-hosted container stack has its own, read from AWS Secrets Manager: `SOLVER_SOLANA_KEYPAIR`,
`SOLVER_STELLAR_SECRET`, `DATABASE_URL`, and any `REDIS_URL` or `KAFKA_BROKERS` with credentials in it.
**Known issue:** ECS passes these to the process as plain environment variables, so anything that can read
`/proc/<pid>/environ` or the task definition gets the solver's wallets. Only the arbiter uses KMS. Vercel
is not affected.

## Promotion checklist

1. `scripts/check-cctp-interface.sh`, because Circle can redeploy its contracts.
2. Deploy the wrapper: `scripts/deploy-cctp-wrapper-v2.sh` (dry run by default; gated on the
   interface check, the test suite, a release build, the deployer's XLM, and a typed confirmation).
   It takes `ADMIN`, `PAUSER` and `FEE_RECIPIENT` from v1's record in `deployments/mainnet.json`.
3. Fill `NEXT_PUBLIC_STELLAR_CCTP_WRAPPER_CONTRACT_ID` in `.env.production` from
   `deployments/mainnet.json` (`cctpWrapperV2`).
4. Set the `NEXT_PUBLIC_*` values in Vercel **before** the build. They are fixed at build time, so setting
   them afterwards does nothing. On the container path they are Docker build arguments, for the same reason.
5. `scripts/check-env-files.sh`.
6. Confirm the bug-bounty period agreed as the launch gate has actually elapsed.

`ADMIN` and `PAUSER` must be different keys held by different operators. The pauser exists so
a compromised admin can still be stopped by someone else; making them the same address
removes the only check on a stolen admin key. v1's deploy script (`scripts/deploy-cctp-wrapper.sh`)
warns, but does not block; v2's reuses v1's addresses.
