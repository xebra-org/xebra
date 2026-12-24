import {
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

/** Raw JSON-RPC: the SDK's own reader breaks on transaction meta newer than it knows. */
async function settled(hash: string): Promise<void> {
  const status = await until(
    async () => {
      const res = await fetch(STELLAR.rpc, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getTransaction",
          params: { hash },
        }),
      });
      const found = (await res.json()).result?.status as string | undefined;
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

async function builder(source: string) {
  const account = await server.getAccount(source);
  return new TransactionBuilder(account, {
    fee: "1000000",
    networkPassphrase: STELLAR.passphrase,
  }).setTimeout(300);
}

function failedCalls(sim: rpc.Api.SimulateTransactionErrorResponse): string[] {
  return (sim.events ?? []).flatMap((e) => {
    const body = e.event().body().v0();
    const topic = body.topics()[0];
    if (!topic || String(scValToNative(topic)) !== "error") return [];
    const data = scValToNative(body.data());
    return Array.isArray(data) && data[0] === "contract call failed" ? [String(data[1])] : [];
  });
}

async function simulate(source: string, contract: string, method: string, args: xdr.ScVal[]) {
  const tx = (await builder(source))
    .addOperation(new Contract(contract).call(method, ...args))
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Refused(sim.error, failedCalls(sim));
  return { tx, sim };
}

async function call(signer: Keypair, contract: string, method: string, args: xdr.ScVal[]) {
  const { tx, sim } = await simulate(signer.publicKey(), contract, method, args);
  const hash = await post(rpc.assembleTransaction(tx, sim).build(), signer);
  return { hash, value: sim.result ? scValToNative(sim.result.retval) : undefined };
}

async function read<T>(source: string, contract: string, method: string, args: xdr.ScVal[]) {
  const { sim } = await simulate(source, contract, method, args);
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
  const tx = (await builder(signer.publicKey()))
    .addOperation(Operation.changeTrust({ asset: USDC }))
    .addOperation(
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: "2000",
        destination: signer.publicKey(),
        destAsset: USDC,
        destAmount: `${amount / 10_000_000n}.${String(amount % 10_000_000n).padStart(7, "0")}`,
      }),
    )
    .build();
  return post(tx, signer);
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
  const to = new Uint8Array(32);
  to.set(
    Uint8Array.from(recipient.slice(2).match(/../g) ?? [], (b) => Number.parseInt(b, 16)),
    12,
  );
  const { hash } = await call(signer, STELLAR.tokenMessenger, "deposit_for_burn_with_hook", [
    address(who),
    i128(amount),
    xdr.ScVal.scvU32(ARC.domain),
    bytes(to),
    address(STELLAR.usdc),
    bytes(new Uint8Array(32)),
    i128(maxFee),
    xdr.ScVal.scvU32(2000),
    bytes(hook),
  ]);
  return hash;
}

/** What `amount` USDC (7 decimals) buys in the vault now. Holds while the vault has no strategy. */
export async function sharesFor(who: string, amount: bigint): Promise<bigint> {
  const [supply, held] = await Promise.all([
    read<bigint>(who, STELLAR.vault, "total_supply", []),
    read<bigint>(who, STELLAR.usdc, "balance", [address(STELLAR.vault)]),
  ]);
  return held === 0n ? amount : (amount * supply) / held;
}

export async function balances(who: string): Promise<{ usdc: bigint; shares: bigint }> {
  const [usdc, shares] = await Promise.all([
    read<bigint>(who, STELLAR.usdc, "balance", [address(who)]),
    read<bigint>(who, STELLAR.vault, "balance", [address(who)]),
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
    await simulate(stranger, STELLAR.messageTransmitter, "receive_message", [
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
