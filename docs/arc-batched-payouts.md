# Batched payouts out of Arc, without a new contract

**Result (Arc testnet, 2026-12-05): it works.** One transaction from an ordinary wallet (an EOA)
approved the existing `XebraCctpWrapper` and called `bridge()` three times, to three recipients on
three chains, all or nothing. No contract was written, deployed or changed. Nothing was sent on
mainnet, and nothing in the site or API does this yet.

It uses two contracts Arc predeploys
([batched transactions](https://docs.arc.io/arc/concepts/batched-transactions.md),
[memos](https://docs.arc.io/arc/concepts/transaction-memos.md)). Both keep the wallet as
`msg.sender` of every inner call, so the wrapper pulls USDC from the wallet exactly as it does today.

| | Address, the same on testnet and mainnet |
|---|---|
| `Multicall3From` | `0x522fAf9A91c41c443c66765030741e4AaCe147D0` |
| `Memo` | `0x5294E9927c3306DcBaDb03fe70b92e01cCede505` |

Both have code on both networks, byte for byte the same (`cast code`, keccak `0xcd143ed0…d687` and
`0x3e5d663b…7b95`).

The transaction is `Multicall3From.aggregate3` with `allowFailure: false` on every entry:

```text
USDC.approve(wrapper, sum of the amounts)
wrapper.bridge(payout 1)        or  Memo.memo(wrapper, bridge(payout 1), memoId, memo)
wrapper.bridge(payout 2)
…
```

`scripts/test-arc-batch-testnet.sh` builds it, simulates it, sends it and checks the results.

## Proven with real testnet transactions

Wrapper `0xEdf6867df28F6A5EdE4c3B701c9E9e5091FDef75`, sender
`0xe78B36D25c5a53a87ef565ACD7e0CA7204AEF57f`, 1 USDC per payout, Standard speed.

| What | Transaction | Observed |
|---|---|---|
| Three payouts, the third unfunded | [`0x5faf38cf…a3a5`](https://explorer.testnet.arc.io/tx/0x5faf38cfd3909e8d786d62cdecb4cd4df2408713151ffe484bc6ac88cd4ca3a5) | Mined and reverted. No logs, no USDC moved, no allowance left, `seq` and `accruedFees` unchanged. Only gas was paid (0.010659 USDC) |
| Approve and three payouts | [`0x815e1e87…d332`](https://explorer.testnet.arc.io/tx/0x815e1e87532f9c67d274be73a920fe78b168967cf5a4c32272ad807e04f3d332) | Three `BridgeInitiated`, each naming the wallet as `user`. Circle listed three messages under the one hash and forwarded all three: Base, OP and Arbitrum Sepolia recipients each got 0.70, within 45 s. 431,196 gas |
| One `bridge()` inside `Memo.memo` | [`0x1ab98219…0a14`](https://explorer.testnet.arc.io/tx/0x1ab982190b9df0db093c8e322f4b63235d5c8df398e70434a41f8fa23cdc0a14) | `Memo` event with `sender` = the wallet and the hash of the `bridge()` call data; `BridgeInitiated.user` = the wallet; delivered. The approval was its own transaction. 218,791 gas |
| Approve and two payouts, each with its own memo | [`0x410275c6…4915`](https://explorer.testnet.arc.io/tx/0x410275c6d3769e1841a910114d0dd9020de21344ce2a9d24621c721bc7684915) | Two `Memo` and two `BridgeInitiated` events, sender = the wallet; both delivered, within 17 s. 343,081 gas |

After each, the sender's balance had moved by exactly the amounts plus gas, the wrapper held only its
accrued fees, and no allowance was left over.

## Only simulated (`eth_call` / `eth_estimateGas`, nothing sent)

- **A bad destination undoes the batch.** A second payout to a domain the wrapper does not list
  reverts the whole call with `DomainNotAllowed()`.
- **`allowFailure: true` is not all or nothing.** With the third payout unfunded the call succeeds,
  so the other two would be sent. Anything built on this must set `false`.
- **A memo does not swallow errors.** A failing inner `bridge()` reverts with `MemoFailed(bytes)`.
- **Mainnet.** With the mainnet wrapper (`0x11b30470…f4c3`) and a balance injected by an `eth_call`
  state override: approve plus two payouts succeeds, approve plus two memo-wrapped payouts succeeds,
  and an unlisted domain reverts the batch.
- **Size.** Testnet gas estimates for approve plus N payouts to one destination, balance injected the
  same way: 1: 269k, 3: 481k, 10: 1.23M, 25: 2.85M, 50: 5.54M, 100: 10.9M. About 108k per further
  payout, against a 30M testnet block. Estimates run above the gas actually used.

## Not proven

- Any mainnet transaction.
- **A browser wallet.** The sender here was a command-line key. Arc's memo page names MetaMask and
  Rabby as supported, but what a wallet shows the person for a call to `Multicall3From` was not seen.
  Such a call can make any contract call as the wallet, so the person is trusting whatever built it.
- Smart-contract wallets (Safe, ERC-4337). Arc says `CallFrom` rejects them. EIP-7702 delegated
  accounts were not tried either.
- Solana as one of the destinations in a batch, and Fast speed.
- More than three payouts in a real transaction.
- A forward that fails inside a batch, and claiming it.
- What a blocklisted sender or recipient does to a batch.

## Before this could be a product

These are gaps in the app, not in the contracts:

1. **Tracking and `/claim` see only the first payout.** `/api/delivery` (and so the page's progress
   and `GET /v1/transfers/{chain}/{tx}`) and `/api/attestation` (and so `/claim`) both read
   `messages[0]` of Circle's answer for a transaction hash. If payout 2 or 3 failed to forward, the
   site would not show it or offer to claim it. The money would not be lost, since anyone holding
   Circle's attestation can submit the mint, but a person could not do it from our page. Fix this
   before offering batches.
2. **One approval, exactly the sum.** An approval for more would stay behind after the transaction.
3. **Fees and limits are per payout.** Each leg pays at least the wrapper's floor and Circle's
   delivery fee, and is held to its minimum and maximum (1 to 100 USDC on mainnet today). The testnet
   wrapper still charges the old 0.30 floor, so 0.70 of each 1 USDC arrived here; mainnet's floor is
   0.01.
4. **Deadlines.** Every `bridge()` carries its own, at most an hour out, and one expired leg reverts
   the whole batch.
5. **Seven destinations are refused on mainnet** until the wrapper lists them
   ([`arc-wrapper.md`](./arc-wrapper.md#which-routes-use-it)); one such leg reverts the whole batch.
6. **Screening.** Arc tells anyone running an off-chain blocklist to account for calls routed through
   these two contracts.

## Run it again

```bash
SENDER=0x… SIMULATE=1 scripts/test-arc-batch-testnet.sh          # nothing sent, no key
PRIVATE_KEY_FILE=… scripts/test-arc-batch-testnet.sh             # about 6 testnet USDC and gas
```
