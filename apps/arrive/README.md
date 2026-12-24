# Arrive in the vault

USDC sent from another chain lands in a Stellar vault in one transaction, or nothing happens. This is
the page that shows it, on testnet, with test money it gets for you. No wallet, no faucet, no settings.

From the repository root:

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
| `src/app.tsx` | The page. |
| `scripts/live.ts` | The same flow without a browser, checking every promise the page makes. |
| [`packages/sdk/src/arrival`](../../packages/sdk/src/arrival) | Builds the burn. |

```sh
pnpm --filter @xebra/arrive test    # the steps, with the networks faked
pnpm --filter @xebra/arrive live    # the real thing, about 80 seconds
```

`pnpm --filter @xebra/arrive build` writes a static site to `dist/`.
