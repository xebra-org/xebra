# Arrive in the vault

USDC sent from another chain lands in a Stellar vault in one transaction, or nothing happens. This is
the page that shows it, on testnet, with test money it gets for you. No wallet, no faucet, no settings.

It is live at <https://xebra.exchange/arrive>. The main site passes that address on to this app
(`rewrites` in [`apps/web/next.config.ts`](../web/next.config.ts)), which stays separate so that no
testnet setting can reach the mainnet build. The API and MCP server are there too, at `/arrive/v1` and
`/arrive/mcp`.

To run it yourself, from the repository root:

```sh
pnpm install && pnpm --filter "./packages/*" build && pnpm --filter @xebra/arrive dev
```

Open <http://localhost:3300>.

1. **Get test USDC** (about 35 s). Opens test accounts, buys 5 test USDC on Stellar's testnet
   exchange with free XLM, and moves it to Arc testnet through Circle.
2. **Send 2 USDC** (about 20 s). You sign on Arc only. Circle signs, a stranger tries to take the
   transfer and is refused, then another account finishes it: the USDC is minted on Stellar and
   deposited into the vault in one transaction, and you hold the shares.
3. **Break the vault** (about 12 s). The same transfer, asking for more shares than the vault gives.
   The vault refuses, so the arrival is cancelled and the transfer stays unused.
4. **Take it as plain USDC.** Only you can sign that.

## Pay many people at once

<http://localhost:3300/batch> pays up to five people on five chains (Arc, Base, Avalanche, Optimism,
Polygon) with one Stellar signature, through
[`contracts/stellar-batch-router`](../../contracts/stellar-batch-router). Edit the list or paste one
(`chain, address, amount` on each line), then pay. Each payment is followed until Circle delivers it.

**Spoil one payment first** sets the last payment's fee limit to zero. The live contract refuses the
whole batch when it is simulated, so nobody is paid and nothing is sent.

Deliveries usually land in under a minute. Five is Stellar's limit for one transaction, not ours. The router is not audited and not on
mainnet.

## The API

Any app can ask for a deposit; the person signs in the wallet they already have. It runs with the page,
at the same address, and needs no key.

```sh
curl localhost:3300/v1/deposits -d '{"from":"arc","amount":"5","beneficiary":"G..."}'
```

| | |
|---|---|
| `GET /v1/vaults` | The vaults a deposit can go into. One, on testnet. |
| `POST /v1/deposits/quote` | `amount`: the fee, the shares expected and the fewest accepted. |
| `POST /v1/deposits` | `amount` and `beneficiary`: the same, the two Arc transactions to sign in order (`approve`, `burn`), and a `link` to this page for a person to approve instead. |
| `GET /v1/deposits/arc/{tx}` | `not_found`, `waiting_for_circle`, `ready_to_finish`, `deposited` or `delivered_as_usdc`, from the burn's hash. |
| `POST /v1/deposits/arc/{tx}/finish` | Submits the arrival. Anyone may, and repeating it is safe. |

Amounts are text, from 1 to 100 USDC. Errors are `{ "error": { "code", "message" } }`. The beneficiary
must be an ordinary account (`G...`): one that cannot sign could never take plain USDC if the vault kept
refusing. It also needs a USDC trustline to do that, but not for the deposit itself.

## For assistants (MCP)

The same thing at `/mcp`, with four tools: `list_vaults`, `quote_deposit`, `create_deposit_link` and
`get_deposit_status`. None can sign or send: the assistant hands over a link and the person approves it.

```sh
claude mcp add --transport http xebra-testnet http://localhost:3300/mcp
```

Then ask: *put 5 USDC from Arc into a Stellar vault for G...*

## What is real

- The transfers are real, on Arc testnet and Stellar testnet, through Circle's CCTP contracts and
  [`contracts/stellar-arrival`](../../contracts/stellar-arrival). The page links each one.
- The stranger's attempt and the failed deposit are simulated against the live network and refused
  there, so nothing is sent for them. On-chain copies of both are in the contract's proof table.
- "You" and the account that finishes the transfer are throwaway keys kept in the browser tab. In a
  real app you would sign with your own wallet.
- The vault is a DeFindex vault with no strategy, so it earns nothing.
- Testnet only. Not audited, not on mainnet.

## Where things are

| | |
|---|---|
| `src/demo.ts` | The steps, with retry from the one that failed. No React, no network code. |
| `src/lib/net.ts` | What each step asks of the two networks (`arc.ts`, `stellar.ts`, `circle.ts`). |
| `src/app.tsx` | The deposit page. |
| `src/batch-app.tsx`, `src/batch.ts`, `src/payments.ts` | The batch page, its steps, and how a list is read. |
| `src/api/deposits.ts` | Pricing, building, following and finishing a deposit. `http.ts` and `mcp.ts` are thin layers over it. |
| `scripts/live.ts` | The same flow without a browser, checking every promise the page makes. |
| [`packages/sdk/src/arrival`](../../packages/sdk/src/arrival) | Builds the burn. |

```sh
pnpm --filter @xebra/arrive test    # the steps, with the networks faked
pnpm --filter @xebra/arrive live       # the page's flow on the real testnets, about 80 seconds
pnpm --filter @xebra/arrive live:batch # the batch page's flow, about a minute
pnpm --filter @xebra/arrive live:api   # the API, with the dev server running
```

`pnpm --filter @xebra/arrive build` writes the page to `dist/`, the API to `dist-api/`, and both to
`.vercel/output/` for Vercel.
