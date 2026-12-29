# The tests that lied

The contract had 41 passing tests. They covered fee arithmetic across the full `i128` range,
every parameter ceiling a compromised admin cannot exceed, the reentrancy guard, the solvency
invariant, every revert path.

They could not have caught the bug that would have failed **100% of transfers**.

## One line

```rust
env.mock_all_auths();
```

That is in the test fixture, so every test ran with the host's authorization checks disabled.
That is reasonable, because it is how you test business logic without building signature trees by
hand. It also meant the entire authorization surface was untested, and that is where the bug was.

## The bug

`bridge()` calls the USDC contract's `approve` so Circle can pull the principal with
`transfer_from`. The expiry was computed the obvious way:

```rust
usdc_client.approve(&req.user, &messenger, &q.net_burned,
                    &(env.ledger().sequence() + APPROVAL_TTL_LEDGERS));
```

Soroban matches every sub-invocation against the signed authorization tree **argument by
argument**. That expiry gets computed twice: once during *simulation*, when the wallet builds and
signs the tree, and again during *execution*, when the host verifies it.

Those are always different ledgers. Simulation runs against the last closed ledger; the
transaction is applied in a later one. The two values can never agree, so the host rejects the
call with an authorization error that names nothing about the cause.

It would have failed every transfer, every time, with a useless error message.

## Why it survived so long

- **The tests skipped auth matching.** By design, and reasonably. But it meant nothing in the
  suite could see it.
- **The contract had never run on any network,** not even testnet. Unit tests were the only evidence it
  worked.
- **You cannot see it by reading.** The line looks correct, and the value is sensible. The problem is that
  it is worked out twice, at two moments the developer never thinks of as separate.

## The fix

Make the expiry part of the signed request:

```rust
pub approval_expiration_ledger: u32,
```

Now every argument in the tree comes from data the user signed, and the contract bounds it at
execution: not already past, and not further ahead than the TTL ceiling. Both evaluations now see the same
value, so the tree matches.

## The test that would have caught it

It has to read the *recorded* tree:

```rust
#[test]
fn approval_expiry_comes_from_the_request_not_the_ledger() {
    let s = setup();
    s.env.ledger().set_sequence_number(500);
    let r = req(&s, 1_000_0000000);   // built once, as a wallet would sign it once

    s.wrapper.bridge(&r);
    let first = recorded_approve_expiration(&s.env, &s.usdc);

    s.env.ledger().set_sequence_number(507);
    s.wrapper.bridge(&r);
    let second = recorded_approve_expiration(&s.env, &s.usdc);

    assert_eq!(first, second, "the auth tree must not move with the ledger");
}
```

Reverting the fix makes it fail with `left: Some(560), right: Some(530)`, the same mismatch that would
have failed on chain. A regression test should reproduce the production failure like this.

## The lesson

**A mock that makes tests possible also makes a class of bug invisible.** Know which class.

`mock_all_auths()` is not wrong. Using it everywhere and concluding "the contract is tested" is.
For anything the mock hides, such as authorization trees, signature verification and replay protection, you
need at least one test that goes the other way.

Forty-one tests seemed to say the contract was correct. They said its arithmetic was correct, which was
never in doubt.
