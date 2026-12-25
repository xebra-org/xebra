import {
  Account,
  Address,
  Asset,
  Contract,
  type Keypair,
  Operation,
  type Transaction,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { encodeBridgeRequest } from "@xebra/sdk/build";
import type { Payment, Price } from "../payments.js";
import { CHAINS } from "../payments.js";
import { type Attested, forwardFee } from "./circle.js";
import { ARC, STELLAR } from "./config.js";
import { until } from "./wait.js";

const server = new rpc.Server(STELLAR.rpc);
const USDC = new Asset("USDC", STELLAR.usdcIssuer);

const bytes = (b: Uint8Array) => xdr.ScVal.scvBytes(b as Buffer);
const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" });
const address = (a: string) => new Address(a).toScVal();

/** A contract said no while the call was being simulated, so nothing was sent. */
export class Refused extends Error {
  constructor(
    readonly detail: string,
    /** The functions whose calls failed, deepest last. */
    readonly calls: readonly string[],
  ) {
    super(detail.split("\n")[0]);
  }
  /** The first contract error number in the reply. */
  get code(): number | undefined {
    const code = this.detail.match(/Error\(Contract, #(\d+)\)/)?.[1];
    return code === undefined ? undefined : Number(code);
  }
}

async function post(tx: Transaction, signer: Keypair): Promise<string> {
  tx.sign(signer);
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") {
    throw new Error("Stellar testnet did not take the transaction. Try again.");
  }
  await settled(sent.hash);
  return sent.hash;
}

async function ask<T>(method: string, params: object): Promise<T> {
  const res = await fetch(STELLAR.rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const { result } = await res.json();
  if (!result) throw new Error(`${method} gave no answer`);
  return result as T;
}

/** Raw JSON-RPC: the SDK's own reader breaks on transaction meta newer than it knows. */
async function settled(hash: string): Promise<void> {
  const status = await until(
    async () => {
      const { status: found } = await ask<{ status: string }>("getTransaction", { hash });
      return found === "NOT_FOUND" ? undefined : found;
    },
    {
      everyMs: 1000,
      forMs: 90_000,
      otherwise: "Stellar testnet has not confirmed the transaction yet. Try again in a minute.",
    },
  );
  if (status !== "SUCCESS") throw new Error("The transaction failed on Stellar testnet.");
}

const builder = (account: Account) =>
  new TransactionBuilder(account, {
    fee: "1000000",
    networkPassphrase: STELLAR.passphrase,
  }).setTimeout(300);

function failedCalls(sim: rpc.Api.SimulateTransactionErrorResponse): string[] {
  return (sim.events ?? []).flatMap((e) => {
    const body = e.event().body().v0();
    const topic = body.topics()[0];
    if (!topic || String(scValToNative(topic)) !== "error") return [];
    const data = scValToNative(body.data());
    return Array.isArray(data) && data[0] === "contract call failed" ? [String(data[1])] : [];
  });
}

async function simulate(source: Account, contract: string, method: string, args: xdr.ScVal[]) {
  const tx = builder(source)
    .addOperation(new Contract(contract).call(method, ...args))
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Refused(sim.error, failedCalls(sim));
  return { tx, sim };
}

async function call(signer: Keypair, contract: string, method: string, args: xdr.ScVal[]) {
  const { tx, sim } = await simulate(
    await server.getAccount(signer.publicKey()),
    contract,
    method,
    args,
  );
  const hash = await post(rpc.assembleTransaction(tx, sim).build(), signer);
  return { hash, value: sim.result ? scValToNative(sim.result.retval) : undefined };
}

async function read<T>(contract: string, method: string, args: xdr.ScVal[]) {
  const { sim } = await simulate(new Account(STELLAR.reader, "0"), contract, method, args);
  if (!sim.result) throw new Error(`${method} gave no answer`);
  return scValToNative(sim.result.retval) as T;
}

export async function friendbot(who: string): Promise<void> {
  const res = await fetch(`${STELLAR.friendbot}?addr=${who}`);
  if (!res.ok) {
    throw new Error("Stellar's test faucet is busy. Wait a moment and try again.");
  }
}

/** Buys test USDC with free test XLM on Stellar's own testnet exchange. `amount` has 7 decimals. */
export async function buyUsdc(signer: Keypair, amount: bigint): Promise<string> {
  const tx = builder(await server.getAccount(signer.publicKey()))
    .addOperation(Operation.changeTrust({ asset: USDC }))
    .addOperation(
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: "9000",
        destination: signer.publicKey(),
        destAsset: USDC,
        destAmount: `${amount / 10_000_000n}.${String(amount % 10_000_000n).padStart(7, "0")}`,
      }),
    )
    .build();
  return post(tx, signer);
}

/** A 20-byte EVM address as the 32 bytes CCTP carries. */
function evmBytes32(evm: string): Uint8Array {
  const out = new Uint8Array(32);
  out.set(
    Uint8Array.from(evm.slice(2).match(/../g) ?? [], (b) => Number.parseInt(b, 16)),
    12,
  );
  return out;
}

/** Moves the test USDC to Arc through Circle, which delivers it there and pays Arc's gas. */
export async function sendToArc(
  signer: Keypair,
  recipient: string,
  amount: bigint,
): Promise<string> {
  const who = signer.publicKey();
  const { sequence } = await server.getLatestLedger();
  await call(signer, STELLAR.usdc, "approve", [
    address(who),
    address(STELLAR.tokenMessenger),
    i128(amount),
    xdr.ScVal.scvU32(sequence + 500),
  ]);
  // Twice the quote in Stellar's 7 decimals: below what the forwarder needs, nobody delivers it.
  const maxFee = (await forwardFee(STELLAR.domain, ARC.domain)) * 20n;
  const hook = new Uint8Array(32);
  hook.set(new TextEncoder().encode("cctp-forward"));
  const { hash } = await call(signer, STELLAR.tokenMessenger, "deposit_for_burn_with_hook", [
    address(who),
    i128(amount),
    xdr.ScVal.scvU32(ARC.domain),
    bytes(evmBytes32(recipient)),
    address(STELLAR.usdc),
    bytes(new Uint8Array(32)),
    i128(maxFee),
    xdr.ScVal.scvU32(2000),
    bytes(hook),
  ]);
  return hash;
}

/** What `amount` USDC (7 decimals) buys in the vault now. Holds while the vault has no strategy. */
export async function sharesFor(amount: bigint): Promise<bigint> {
  const [supply, held] = await Promise.all([
    read<bigint>(STELLAR.vault, "total_supply", []),
    read<bigint>(STELLAR.usdc, "balance", [address(STELLAR.vault)]),
  ]);
  return held === 0n ? amount : (amount * supply) / held;
}

export async function balances(who: string): Promise<{ usdc: bigint; shares: bigint }> {
  const [usdc, shares] = await Promise.all([
    read<bigint>(STELLAR.usdc, "balance", [address(who)]),
    read<bigint>(STELLAR.vault, "balance", [address(who)]),
  ]);
  return { usdc, shares };
}

export interface Receipt {
  outcome: "deposited" | "delivered" | "fallback";
  amount: bigint;
  fee: bigint;
  shares: bigint;
}

/** Finishes a transfer. Anyone can: the signer pays the network fee and decides nothing. */
export async function arrive(signer: Keypair, m: Attested) {
  const { hash, value } = await call(signer, STELLAR.arrival, "arrive", [
    bytes(m.message),
    bytes(m.attestation),
  ]);
  return { hash, receipt: value as Receipt };
}

/** Takes the USDC without the vault. Only the person it was sent to can. */
export async function arrivePlain(beneficiary: Keypair, m: Attested) {
  const { hash, value } = await call(beneficiary, STELLAR.arrival, "arrive_plain", [
    bytes(m.message),
    bytes(m.attestation),
  ]);
  return { hash, receipt: value as Receipt };
}

/** A stranger goes straight to Circle's contract with the signed transfer. Must be refused. */
export async function tryToTake(stranger: string, m: Attested): Promise<Refused> {
  try {
    await simulate(new Account(stranger, "0"), STELLAR.messageTransmitter, "receive_message", [
      address(stranger),
      bytes(m.message),
      bytes(m.attestation),
    ]);
  } catch (e) {
    if (e instanceof Refused) return e;
    throw e;
  }
  throw new Error("The stranger was accepted. This must never happen.");
}

export interface Arrival extends Receipt {
  hash: string;
  beneficiary: string;
}

const LEDGER_SECONDS = 5;

/**
 * The arrival of one CCTP message, from the contract's own event, or undefined if it has not
 * arrived. `since` is when it was burned (Unix seconds). Testnet nodes keep about a week of events.
 */
export async function findArrival(
  message: Uint8Array,
  since: number,
): Promise<Arrival | undefined> {
  const nonce = bytes(message.slice(12, 44));
  const { latestLedger, oldestLedger } = await ask<{ latestLedger: number; oldestLedger: number }>(
    "getHealth",
    {},
  );
  const age = Math.ceil((Date.now() / 1000 - since) / LEDGER_SECONDS) + 60;
  const filters = [
    {
      type: "contract",
      contractIds: [STELLAR.arrival],
      topics: [[xdr.ScVal.scvSymbol("arrived").toXDR("base64"), "*", nonce.toXDR("base64")]],
    },
  ];
  let page: object = { startLedger: Math.max(latestLedger - age, oldestLedger + 10) };
  for (;;) {
    const found = await ask<{
      events: { txHash: string; topic: string[]; value: string }[];
      cursor?: string;
      latestLedger: number;
    }>("getEvents", { filters, ...page });
    const event = found.events[0];
    if (event) {
      const value = scValToNative(xdr.ScVal.fromXDR(event.value, "base64")) as Receipt;
      return {
        hash: event.txHash,
        beneficiary: String(scValToNative(xdr.ScVal.fromXDR(event.topic[1] ?? "", "base64"))),
        outcome: value.outcome,
        amount: value.amount,
        fee: value.fee,
        shares: value.shares,
      };
    }
    // One answer covers a limited stretch of ledgers; the cursor's top 32 bits say where it stopped.
    if (!found.cursor) return undefined;
    const stopped = Number(BigInt(found.cursor.split("-")[0] ?? "0") >> 32n);
    if (stopped >= found.latestLedger - 1) return undefined;
    page = { pagination: { cursor: found.cursor } };
  }
}

/** The most Circle may take to deliver one payment, with 7 decimals: its high quote. */
const deliveryCeiling = async (domain: number) => (await forwardFee(STELLAR.domain, domain)) * 10n;

/** What one payment costs and what arrives, from the wrapper contract itself. */
export async function pricePayment(p: Payment): Promise<Price> {
  const { domain } = CHAINS[p.chain];
  const maxFee = await deliveryCeiling(domain);
  const quote = await read<{ fee: bigint; net_burned: bigint }>(STELLAR.batchWrapper, "quote", [
    i128(p.amount * 10n),
    xdr.ScVal.scvBool(false),
    xdr.ScVal.scvU32(domain),
    i128(maxFee),
  ]);
  return { maxFee, fee: quote.fee, burned: quote.net_burned / 10n };
}

export interface PricedPayment extends Payment {
  price: Price;
}

/**
 * Pays everybody in one Stellar transaction, or nobody. `user.require_auth` covers the whole batch,
 * so one signature is all it takes.
 */
export async function payBatch(signer: Keypair, payments: PricedPayment[]): Promise<string> {
  const user = signer.publicKey();
  const { sequence } = await server.getLatestLedger();
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 1200);
  const requests = payments.map((p) =>
    encodeBridgeRequest({
      user,
      amount: p.amount * 10n,
      destinationDomain: CHAINS[p.chain].domain,
      mintRecipient: evmBytes32(p.address),
      maxFee: p.price.maxFee,
      minFinalityThreshold: 2000,
      recipientNeedsAccount: false,
      recipientOwner: new Uint8Array(32),
      approvalExpirationLedger: sequence + 60,
      // The fee shown is the most that can be taken: a higher one cancels the batch.
      maxWrapperFee: p.price.fee,
      deadline,
    }),
  );
  const { hash } = await call(signer, STELLAR.batchRouter, "batch", [
    address(user),
    xdr.ScVal.scvVec(requests),
  ]);
  return hash;
}
