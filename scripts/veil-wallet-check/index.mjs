#!/usr/bin/env node
/**
 * Read-only check of a Veil wallet (a C... address) for the bridge() call Xebra sends it, on mainnet.
 *
 * Why: Veil's popup reports a wallet that fails its authorization check as only
 * "HostError: Error(Auth, InvalidAction)" and drops the diagnostic events that name the reason.
 * This script reads the wallet's own settings and replays the call in enforce mode with a made-up
 * signature, so the reason is printed. It signs nothing, sends nothing and spends nothing: it only
 * reads ledger entries and runs simulateTransaction.
 *
 * Usage: node scripts/veil-wallet-check/index.mjs C... [rpcUrl]
 *
 * Needs the repo installed (pnpm install): it loads @stellar/stellar-sdk from apps/web.
 */
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const {
  Address,
  Account,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
  Operation,
} = require("@stellar/stellar-sdk");

const WALLET = process.argv[2];
const RPC = process.argv[3] ?? "https://mainnet.sorobanrpc.com";
const WRAPPER = "CCPVTWII2TW6VVSVA4JQ2KFHICGBG4QVAHPIGUPSIW3E4VNPUI4Y2WQR";
const USDC = "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";
const SPENDING_PLACEHOLDER = "GDZZZV63F63EL63XSKXE6V535JYUW2WFO6VKLYH73LCOUJCUCDRFPNIW";
if (!WALLET || !/^C[A-Z2-7]{55}$/.test(WALLET)) {
  console.error("Give the Veil wallet address (C...) as the first argument.");
  process.exit(2);
}
const server = new rpc.Server(RPC);
const plain = (v) =>
  JSON.stringify(v, (_k, x) =>
    typeof x === "bigint"
      ? x.toString()
      : x && x.type === "Buffer"
        ? Buffer.from(x.data).toString("hex")
        : x,
  );
const say = (k, v) => console.log(`${k.padEnd(34)} ${v}`);
const text = (b) => Buffer.from(b).toString("utf8");

async function sim(tx) {
  return server.simulateTransaction(tx);
}
function eventsOf(r) {
  return (r.events ?? []).map((e) => {
    try {
      const b = e.event().body().v0();
      return [...b.topics(), b.data()]
        .map((v) => {
          try {
            return plain(scValToNative(v));
          } catch {
            return v.switch().name;
          }
        })
        .join(" | ");
    } catch {
      return "?";
    }
  });
}
function call(source, contract, fn, ...args) {
  return new TransactionBuilder(new Account(source, "0"), {
    fee: "100",
    networkPassphrase: Networks.PUBLIC,
  })
    .addOperation(new Contract(contract).call(fn, ...args))
    .setTimeout(60)
    .build();
}

// 1. Is the contract there, and what is in its settings?
const key = xdr.LedgerKey.contractData(
  new xdr.LedgerKeyContractData({
    contract: new Address(WALLET).toScAddress(),
    key: xdr.ScVal.scvLedgerKeyContractInstance(),
    durability: xdr.ContractDataDurability.persistent(),
  }),
);
const found = await server.getLedgerEntries(key);
if (found.entries.length === 0) {
  say(
    "deployed on chain",
    "NO. The wallet contract has never been deployed (or its entry expired).",
  );
  say(
    "meaning",
    "Veil cannot authorize anything from it until it is deployed; a call fails at the authorization check.",
  );
  process.exit(0);
}
say("deployed on chain", "yes");
const inst = found.entries[0].val.contractData().val().instance();
const storage = {};
for (const e of inst.storage() ?? []) {
  try {
    const k = scValToNative(e.key());
    storage[Array.isArray(k) ? String(k[0]) : String(k)] = e.val();
  } catch {
    /* skip */
  }
}
const origin = storage.Origin ? text(scValToNative(storage.Origin)) : null;
const rpId = storage.RpId ? text(scValToNative(storage.RpId)) : null;
if (!origin || !rpId) {
  say("looks like a Veil wallet", "NO: no stored origin or rp_id. Check the address you gave.");
  process.exit(0);
}
say("rp_id stored", rpId);
say("origin stored", origin);
const web = origin === "https://app.useveilapp.xyz";
say(
  "origin is Veil's website",
  web
    ? "yes"
    : "NO: the website's passkey signs with origin https://app.useveilapp.xyz, so the wallet refuses it (WalletError #9)",
);

const ro = async (fn, ...a) => {
  const r = await sim(call(SPENDING_PLACEHOLDER, WALLET, fn, ...a));
  return rpc.Api.isSimulationError(r) ? { err: r.error } : { val: scValToNative(r.result.retval) };
};
const nonce = await ro("get_nonce");
say("nonce", nonce.err ?? String(nonce.val));
const signers = await ro("get_signers");
const signerKeys = signers.err ? [] : Object.values(signers.val);
say("signers", signers.err ?? String(signerKeys.length));

const bal = await sim(
  call(
    SPENDING_PLACEHOLDER,
    USDC,
    "balance",
    nativeToScVal(new Address(WALLET), { type: "address" }),
  ),
);
say(
  "USDC in the wallet",
  rpc.Api.isSimulationError(bal) ? bal.error : `${Number(scValToNative(bal.result.retval)) / 1e7}`,
);

// 2. Replay bridge() in enforce mode with a made-up signature that is shaped like a real one, so the
// checks that come before the signature itself (signer, nonce, ceremony type, challenge, flags) run.
const latest = await server.getLatestLedger();
const req = nativeToScVal(
  {
    user: new Address(WALLET),
    amount: 20_000_000n,
    destination_domain: 8,
    mint_recipient: Buffer.alloc(32, 7),
    max_fee: 0n,
    min_finality_threshold: 2000,
    recipient_needs_account: false,
    recipient_owner: Buffer.alloc(32),
    approval_expiration_ledger: latest.sequence + 60,
    max_wrapper_fee: 100_000n,
    deadline: BigInt(Math.floor(Date.now() / 1000) + 600),
  },
  {
    type: {
      user: ["symbol", null],
      amount: ["symbol", "i128"],
      destination_domain: ["symbol", "u32"],
      mint_recipient: ["symbol", "bytes"],
      max_fee: ["symbol", "i128"],
      min_finality_threshold: ["symbol", "u32"],
      recipient_needs_account: ["symbol", "bool"],
      recipient_owner: ["symbol", "bytes"],
      approval_expiration_ledger: ["symbol", "u32"],
      max_wrapper_fee: ["symbol", "i128"],
      deadline: ["symbol", "u64"],
    },
  },
);
const base = call(SPENDING_PLACEHOLDER, WRAPPER, "bridge", req);
const rec = await sim(base);
if (rpc.Api.isSimulationError(rec)) {
  say("bridge() recording simulation", `FAILS: ${rec.error.split("\n")[0]}`);
  console.log(eventsOf(rec).slice(0, 6).join("\n"));
  process.exit(0);
}
say("bridge() recording simulation", "passes");
const entries = rec.result.auth;
const exp = latest.sequence + 100;
const netId = createHash("sha256").update(Networks.PUBLIC).digest();
const signed = entries.map((en) => {
  const c = en.credentials().address();
  const pre = xdr.HashIdPreimage.envelopeTypeSorobanAuthorization(
    new xdr.HashIdPreimageSorobanAuthorization({
      networkId: netId,
      nonce: c.nonce(),
      invocation: en.rootInvocation(),
      signatureExpirationLedger: exp,
    }),
  );
  const payload = createHash("sha256").update(pre.toXDR()).digest();
  const b64 = payload.toString("base64url");
  const authData = Buffer.concat([
    createHash("sha256")
      .update(rpId ?? "")
      .digest(),
    Buffer.from([0x05, 0, 0, 0, 1]),
  ]);
  const cdj = Buffer.from(
    `{"type":"webauthn.get","challenge":"${b64}","origin":"${origin ?? ""}","crossOrigin":false}`,
  );
  const pk = signerKeys[0] ? Buffer.from(signerKeys[0]) : Buffer.alloc(65, 4);
  const sig = xdr.ScVal.scvVec([
    nativeToScVal(pk, { type: "bytes" }),
    nativeToScVal(authData, { type: "bytes" }),
    nativeToScVal(cdj, { type: "bytes" }),
    nativeToScVal(Buffer.alloc(64, 1), { type: "bytes" }),
    nativeToScVal(nonce.val ?? 0n, { type: "u64" }),
  ]);
  en.credentials(
    xdr.SorobanCredentials.sorobanCredentialsAddress(
      new xdr.SorobanAddressCredentials({
        address: c.address(),
        nonce: c.nonce(),
        signatureExpirationLedger: exp,
        signature: sig,
      }),
    ),
  );
  return en;
});
const host = base.operations[0];
const enforce = new TransactionBuilder(new Account(SPENDING_PLACEHOLDER, "0"), {
  fee: "100",
  networkPassphrase: Networks.PUBLIC,
})
  .addOperation(Operation.invokeHostFunction({ func: host.func, auth: signed }))
  .setTimeout(60)
  .build();
const out = await sim(enforce);
if (!rpc.Api.isSimulationError(out)) {
  say("enforce replay", "unexpectedly passed (a made-up signature should not)");
  process.exit(0);
}
say("enforce replay error", out.error.split("\n")[0]);
const ev = eventsOf(out);
console.log("diagnostic events (newest last, trimmed):");
for (const l of ev.slice(-8)) console.log(`  ${l.slice(0, 220)}`);
console.log(
  "\nA failed signature check (Crypto) here is EXPECTED: it means signer, nonce, ceremony, challenge and flags all passed.",
);
console.log(
  "Any Contract error code above (e.g. #3 signer, #6/#7 nonce or challenge) is the wallet's real refusal.",
);
