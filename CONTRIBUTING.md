# Contributing

Xebra moves real USDC on mainnet, so changes here are read with care. If you have found something that
could affect someone's funds, stop and read [`SECURITY.md`](./SECURITY.md) first.

## Setup

You need Node.js 22 or later and pnpm 9.

```bash
pnpm install
cp .env.production.example .env.production   # public mainnet constants, never a secret
pnpm --filter "./packages/*" build           # the app imports the packages' built files
pnpm --filter @xebra/web dev                 # http://localhost:3000
```

The app points at mainnet. Browsing and quotes are read-only, but a signed transaction moves real USDC.
Don't sign with a wallet that holds money you are not willing to move.

The optional Convex rate counter is covered in the README's
["Getting started"](./README.md#getting-started).

## Before opening a pull request

```bash
pnpm lint         # Biome, over the whole repo
pnpm typecheck    # every workspace package
pnpm test         # Vitest, cargo test and forge test
pnpm check:env    # no secrets in env files, and a coherent config
```

CI runs all four on every push, and a pull request needs them to pass.

CI does not run `pnpm check:cctp`, `pnpm check:arc` or `pnpm check:evm`, because they read the live
chains. Run the matching one yourself if you change the wrapper's Circle interface or a pinned chain
constant.

If you change `contracts/stellar-cctp-wrapper-v2` (live) or `contracts/stellar-cctp-wrapper` (retired),
add or update a test in its `src/test.rs` for the exact behaviour you changed. This contract has passed
its tests and still been wrong before: [the tests that lied](./writeups/02-the-tests-that-lied.md) says
how.

## Scope

These parts are deployed, and changes to them are held to a higher bar:

- the web app, the public `/v1` API and the MCP server (`apps/web`);
- the documentation site (`apps/docs`);
- the TypeScript SDK (`packages/sdk`, `@xebra/sdk` on npm);
- the fee wrappers (`contracts/stellar-cctp-wrapper-v2` on Stellar, `contracts/arc-evm` on Arc);
- the Convex backend (`apps/web/convex/`).

The rest is in the repo and not deployed: see ["Repo layout"](./README.md#repo-layout). Pull requests to
either side are welcome. Say which side yours touches.

## Errors

An error that a person or an integrator sees must say what happened, **whether money moved**, and what
to do next. Never show a raw exception. After a network error or a timeout a send may still have gone
out, so check the chain before saying anything about it.

## Opening a pull request

- **Open it against `dev`.** Pull requests merge into `dev` first, and reach `main` in a release.
- Keep it to one change, and link its issue. For anything large, open the issue first so the approach can
  be agreed before the code is written.
- Explain why the change is needed as well as what it does.
- Say so in the description if it touches fee math, how a CCTP message is built, a pinned chain constant,
  or a live contract.

## Reporting bugs

Open a [GitHub issue](https://github.com/xebra-org/xebra/issues) with what you expected, what happened
and how to reproduce it. If the bug could affect funds, report it privately instead, as
[`SECURITY.md`](./SECURITY.md) describes.

## Reach us

Follow [@xebra_exchange on X](https://x.com/xebra_exchange) for releases. We thank contributors there,
so put your X handle in your pull request if you want to be tagged.

For anything else, write to [partners@xebra.exchange](mailto:partners@xebra.exchange). Never send keys,
seed phrases or passwords.

## Code of conduct

This project follows the [Contributor Covenant](./CODE_OF_CONDUCT.md).
