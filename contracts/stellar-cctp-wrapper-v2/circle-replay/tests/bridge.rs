//! Runs `bridge` against Circle's real contracts instead of `MockMessenger`.
//!
//! The wrapper is the WASM built from this repository. Circle's TokenMessengerMinter and
//! MessageTransmitter and the USDC contract are the code and storage deployed on mainnet, captured
//! at one ledger into `fixtures/circle-mainnet.json`. The tests replay that file and never touch the
//! network.
//!
//! ```bash
//! # from contracts/stellar-cctp-wrapper-v2
//! cargo build --release --target wasm32v1-none
//! cargo test --locked --manifest-path circle-replay/Cargo.toml
//! ```
//!
//! After a Circle upgrade, `refresh_fixture` reads mainnet again (read-only RPC) and rewrites the
//! file. `pnpm lint:fix` then puts it back in Biome's format:
//!
//! ```bash
//! cargo test --locked --manifest-path circle-replay/Cargo.toml -- --ignored refresh_fixture
//! ```
//!
//! `mock_all_auths()` is on here too, so no signature is checked. What the host recorded is: the
//! user must be asked for Circle's burn as well as for the two USDC calls.

use kanatoko::soroban_sdk::testutils::{AuthorizedFunction, Events as _};
use kanatoko::soroban_sdk::xdr::{ContractEventBody, ScVal};
use kanatoko::soroban_sdk::{token, vec, Address, BytesN, Env, Symbol};
use kanatoko::{mainnet, AutoRunner, ScenarioFork};

mod wrapper {
    use kanatoko::soroban_sdk;

    soroban_sdk::contractimport!(
        file = "../target/wasm32v1-none/release/xebra_cctp_wrapper_v2.wasm"
    );
}

use wrapper::{BridgeRequest, DomainCfg, Params, Quote};

const FIXTURE: &str = "fixtures/circle-mainnet.json";

const CIRCLE: &str = "CAE2G5Z77UP7GYPYGFOWFGW7C7J6I4YP2AFGSADRKQY62SYUFLPNFTXL";
const USDC: &str = "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";

const DOMAIN_SUI: u32 = 8;
const DOMAIN_ARC: u32 = 26;
const DOMAIN_STELLAR: u32 = 27;

/// `cctp-forward`, zero-padded to 32 bytes: `FORWARD_HOOK` in the wrapper.
const FORWARD_HOOK: [u8; 32] = *b"cctp-forward\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0";

/// 10,000.0000003 USDC. The last digit does not exist in Circle's 6 decimals.
const AMOUNT: i128 = 10_000_0000003;

// Byte offsets in Circle's message: the header, then the burn message.
const SOURCE_DOMAIN: usize = 4;
const DESTINATION_DOMAIN: usize = 8;
const DESTINATION_CALLER: usize = 108;
const MIN_FINALITY_THRESHOLD: usize = 140;
const MINT_RECIPIENT: usize = 184;
const BURN_AMOUNT: usize = 216;
const MAX_FEE: usize = 280;
const HOOK: usize = 376;

struct Setup<'a> {
    env: &'a Env,
    wrapper: wrapper::Client<'a>,
    token: token::Client<'a>,
    circle: Address,
    transmitter: Address,
    user: Address,
}

/// The wrapper with its live mainnet parameters and two of its live domains (read on 2026-12-24):
/// Arc is forwarded, Sui is the one that takes the plain path.
fn setup<'a>(fork: &ScenarioFork<'a>) -> Setup<'a> {
    fork.mock_all_auths();
    let env = fork.env();
    let circle = fork.contract(CIRCLE);
    let usdc = fork.contract(USDC);

    let user = fork.local_account("user");
    fork.fund_local_account(&user, 10_0000000); // XLM, for the USDC trustline's reserve
    fork.invoke::<()>(&usdc, "trust", (user.clone(),));
    fork.invoke::<()>(&usdc, "mint", (user.clone(), 100_000_0000000i128));

    let params = Params {
        fee_bps: 1,
        min_fee: 100_000,
        min_transfer: 1_0000000,
        max_transfer: 10_000_000_0000000,
        max_cctp_fee_bps: 20,
        account_fee: 0,
    };
    let domains = vec![
        env,
        DomainCfg {
            domain: DOMAIN_SUI,
            evm_style: false,
            forward: false,
            max_forward_fee: 0,
            account_creation: false,
            max_forward_fee_new_account: 0,
        },
        DomainCfg {
            domain: DOMAIN_ARC,
            evm_style: true,
            forward: true,
            max_forward_fee: 1_000_000,
            account_creation: false,
            max_forward_fee_new_account: 0,
        },
    ];
    let wrapper_id = fork.deploy(
        wrapper::WASM,
        (
            usdc.clone(),
            circle.clone(),
            fork.local_account("admin"),
            fork.local_account("pauser"),
            fork.local_account("fee-recipient"),
            params,
            domains,
        ),
    );

    Setup {
        env,
        wrapper: wrapper::Client::new(env, &wrapper_id),
        token: token::Client::new(env, &usdc),
        transmitter: fork.invoke(&circle, "get_local_message_transmitter", ()),
        circle,
        user,
    }
}

fn evm_recipient() -> [u8; 32] {
    let mut b = [9u8; 32];
    b[..12].fill(0);
    b
}

fn sui_recipient() -> [u8; 32] {
    [7u8; 32]
}

fn req(
    s: &Setup,
    destination_domain: u32,
    mint_recipient: [u8; 32],
    max_fee: i128,
) -> BridgeRequest {
    BridgeRequest {
        user: s.user.clone(),
        amount: AMOUNT,
        destination_domain,
        mint_recipient: BytesN::from_array(s.env, &mint_recipient),
        max_fee,
        min_finality_threshold: 1000,
        max_wrapper_fee: 1_0000000,
        recipient_needs_account: false,
        recipient_owner: BytesN::from_array(s.env, &[0u8; 32]),
        approval_expiration_ledger: s.env.ledger().sequence() + 30,
        deadline: s.env.ledger().timestamp() + 600,
    }
}

/// What one `bridge` call left behind. The host keeps events, the auth tree and the metered
/// resources of the last call only, so they are read before anything else is invoked.
struct Burn {
    quote: Quote,
    user_paid: i128,
    wrapper_kept: i128,
    message: Vec<u8>,
    user_auths: Vec<(Address, Symbol)>,
    /// Counts toward the 16,384 bytes a transaction may emit, a limit simulation does not enforce
    /// (`contracts/stellar-batch-router/README.md`).
    event_bytes: u32,
}

fn bridge(s: &Setup, r: &BridgeRequest) -> Burn {
    let balances = || {
        (
            s.token.balance(&s.user),
            s.token.balance(&s.wrapper.address),
        )
    };
    let (user_before, wrapper_before) = balances();

    let quote = s.wrapper.bridge(r);
    let event_bytes = s.env.cost_estimate().resources().contract_events_size_bytes;

    let auths = s.env.auths();
    assert_eq!(auths.len(), 1, "one signature covers the whole transfer");
    let (signer, root) = &auths[0];
    assert_eq!(signer, &s.user);
    let user_auths = root
        .sub_invocations
        .iter()
        .map(|sub| match &sub.function {
            AuthorizedFunction::Contract((contract, name, _)) => (contract.clone(), name.clone()),
            other => panic!("unexpected authorization: {other:?}"),
        })
        .collect();

    let message = sent_message(s);

    let (user_after, wrapper_after) = balances();
    Burn {
        quote,
        user_paid: user_before - user_after,
        wrapper_kept: wrapper_after - wrapper_before,
        message,
        user_auths,
        event_bytes,
    }
}

/// The bytes Circle attests to: `message_sent { message }` from its MessageTransmitter.
fn sent_message(s: &Setup) -> Vec<u8> {
    let events = s.env.events().all().filter_by_contract(&s.transmitter);
    let [event] = events.events() else {
        panic!("expected one MessageTransmitter event, got {events:?}");
    };
    let ContractEventBody::V0(body) = &event.body;
    let ScVal::Map(Some(data)) = &body.data else {
        panic!("message_sent data is not a map: {body:?}");
    };
    let ScVal::Bytes(message) = &data[0].val else {
        panic!("message_sent carries no bytes: {body:?}");
    };
    message.to_vec()
}

fn u32_at(message: &[u8], offset: usize) -> u32 {
    u32::from_be_bytes(message[offset..offset + 4].try_into().unwrap())
}

/// A 32-byte big-endian integer, as the EVM encodes a `uint256`.
fn u256_at(message: &[u8], offset: usize) -> u128 {
    assert_eq!(message[offset..offset + 16], [0u8; 16]);
    u128::from_be_bytes(message[offset + 16..offset + 32].try_into().unwrap())
}

fn assert_money_moved(s: &Setup, burn: &Burn) {
    let q = &burn.quote;
    assert_eq!(q.remainder, 3, "the 7th decimal stays with the user");
    assert_eq!(burn.user_paid, q.wrapper_take + q.net_burned);
    assert_eq!(burn.wrapper_kept, q.wrapper_take);
    assert_eq!(s.token.allowance(&s.user, &s.circle), 0);
}

fn assert_user_auths(s: &Setup, burn: &Burn, circle_fn: &str) {
    let name = |n| Symbol::new(s.env, n);
    // `MockMessenger` asks for no authorization, so the last entry exists only here.
    assert_eq!(
        burn.user_auths,
        [
            (s.token.address.clone(), name("transfer")),
            (s.token.address.clone(), name("approve")),
            (s.circle.clone(), name(circle_fn)),
        ]
    );
}

fn forwarded_transfer(s: &Setup) {
    // 0.0214303 USDC, rounded up by the wrapper to Circle's 6 decimals: 0.021431.
    let burn = bridge(s, &req(s, DOMAIN_ARC, evm_recipient(), 214_303));

    // The 1 USDC fee includes Circle's 0.021431, so the wrapper keeps 0.978569.
    let q = &burn.quote;
    assert!(q.forwarded);
    assert_eq!(
        (q.fee, q.forward_fee, q.wrapper_take),
        (1_0000000, 214_310, 9_785_690)
    );
    assert_eq!(q.net_burned, 9_999_0214310);
    assert_money_moved(s, &burn);
    assert_user_auths(s, &burn, "deposit_for_burn_with_hook");

    let m = &burn.message;
    assert_eq!(u32_at(m, SOURCE_DOMAIN), DOMAIN_STELLAR);
    assert_eq!(u32_at(m, DESTINATION_DOMAIN), DOMAIN_ARC);
    assert_eq!(m[DESTINATION_CALLER..][..32], [0u8; 32]);
    assert_eq!(u32_at(m, MIN_FINALITY_THRESHOLD), 1000);
    assert_eq!(m[MINT_RECIPIENT..][..32], evm_recipient());
    assert_eq!(u256_at(m, BURN_AMOUNT), 9_999_021431);
    assert_eq!(u256_at(m, MAX_FEE), 21_431);
    assert_eq!(m[HOOK..], FORWARD_HOOK);

    // Five of these fit in one batch-router transaction (14,880). A sixth does not (17,856).
    assert_eq!(burn.event_bytes, 2_976);
}

fn plain_transfer(s: &Setup) {
    let burn = bridge(s, &req(s, DOMAIN_SUI, sui_recipient(), 1_000_003));

    let q = &burn.quote;
    assert!(!q.forwarded);
    assert_eq!(
        (q.fee, q.forward_fee, q.wrapper_take),
        (1_0000000, 0, 1_0000000)
    );
    assert_eq!(q.net_burned, 9_999_0000000);
    assert_money_moved(s, &burn);
    assert_user_auths(s, &burn, "deposit_for_burn");

    let m = &burn.message;
    assert_eq!(u32_at(m, SOURCE_DOMAIN), DOMAIN_STELLAR);
    assert_eq!(u32_at(m, DESTINATION_DOMAIN), DOMAIN_SUI);
    assert_eq!(m[DESTINATION_CALLER..][..32], [0u8; 32]);
    assert_eq!(u32_at(m, MIN_FINALITY_THRESHOLD), 1000);
    assert_eq!(m[MINT_RECIPIENT..][..32], sui_recipient());
    assert_eq!(u256_at(m, BURN_AMOUNT), 9_999_000000);
    assert_eq!(u256_at(m, MAX_FEE), 100_001);
    assert_eq!(m.len(), HOOK, "a plain burn carries no hook");

    assert_eq!(burn.event_bytes, 2_912);
}

fn circle_mainnet() -> AutoRunner {
    mainnet().cache(FIXTURE)
}

#[test]
fn forwarded_transfer_burns_through_circle() {
    circle_mainnet()
        .offline()
        .run(|fork| forwarded_transfer(&setup(fork)))
        .unwrap();
}

#[test]
fn plain_transfer_burns_through_circle() {
    circle_mainnet()
        .offline()
        .run(|fork| plain_transfer(&setup(fork)))
        .unwrap();
}

#[test]
#[ignore = "reads mainnet and rewrites the fixture"]
fn refresh_fixture() {
    circle_mainnet()
        .refresh()
        .run(|fork| {
            let s = setup(fork);
            forwarded_transfer(&s);
            plain_transfer(&s);
        })
        .unwrap();
}
