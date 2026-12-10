// Browser side of the Veil Connect testnet check. Bundled and served at http://localhost:3000 by
// serve.mjs, the one origin Veil's `xebra-test` app id answers. It runs the site's own Veil code
// (apps/web/lib/wallets/veil.ts and apps/web/lib/veil-bridge.ts) against Stellar TESTNET only:
// every address and URL below is a testnet one, and Veil refuses the call on any other network.
import {
  Account,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import {
  VEIL_CHECK_REFRESH_MS,
  submitBridgeWithVeil,
  veilButtonState,
} from "../../apps/web/lib/veil-bridge";
import {
  VEIL_ORIGIN,
  type VeilSession,
  connectVeil,
  openVeilWindow,
  veilAppId,
  veilErrorMessage,
} from "../../apps/web/lib/wallets/veil";

const APP_ID = veilAppId("testnet");
const RPC_URL = "https://soroban-testnet.stellar.org";
const PASSPHRASE = Networks.TESTNET;
/** Xebra's v2 wrapper on testnet: same wasm as mainnet CCPVTWII…, listed for `xebra-test`. */
const WRAPPER = "CBFPNKGW74AVIC6JKUABIRWI2B4ZJWPSJTVGQD2VTMGCK3BSRR2AW7JC";
const USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const STELLAR_DOMAIN = 27;
const ARC_DOMAIN = 26;
const VIEW_SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

const params = new URLSearchParams(location.search);
/** The Arc testnet address to deliver to, `0x` + 40 hex. */
const recipient = params.get("to") ?? "";
const amountUsdc = params.get("amount") ?? "5";
/**
 * Spend from this G… (the Veil wallet's spending account) instead of the wallet address, as the
 * site's "Spending account" choice does. It must be the connected wallet's own: Veil refuses any
 * other in its window.
 */
const from = params.get("from");
/** Veil's origin. Defaults to the live wallet; set only to try a local build of Veil. */
const veilOrigin = params.get("veil") ?? VEIL_ORIGIN;

const out = document.getElementById("log") as HTMLPreElement;
const state: Record<string, unknown> = {};
(window as unknown as { veilCheck: Record<string, unknown> }).veilCheck = state;
function log(line: string) {
  out.textContent += `${new Date().toISOString()} ${line}\n`;
}

const server = new rpc.Server(RPC_URL);

async function view(contract: string, method: string, ...args: ReturnType<typeof nativeToScVal>[]) {
  const tx = new TransactionBuilder(new Account(VIEW_SOURCE, "0"), {
    fee: "1000000",
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(new Contract(contract).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`${method}: ${sim.error}`);
  if (!sim.result) throw new Error(`${method}: no result`);
  return scValToNative(sim.result.retval);
}

function evmRecipient(addr: string): Uint8Array {
  if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) throw new Error("?to= must be an EVM address");
  const out = new Uint8Array(32);
  for (let i = 0; i < 20; i++) out[12 + i] = Number.parseInt(addr.slice(2 + i * 2, 4 + i * 2), 16);
  return out;
}

let wallet: string | null = null;

document.getElementById("connect")?.addEventListener("click", () => {
  let session: VeilSession;
  try {
    session = openVeilWindow(APP_ID, undefined, veilOrigin);
  } catch (err) {
    log(`connect: ${veilErrorMessage(err)}`);
    return;
  }
  connectVeil(session, "testnet")
    .then(async (c) => {
      wallet = c.address;
      state.wallet = c.address;
      log(`connected ${c.walletName} ${c.address}`);
      const balance = (await view(
        USDC,
        "balance",
        nativeToScVal(from ?? c.address, { type: "address" }),
      )) as bigint;
      state.balanceBefore = balance.toString();
      log(
        `USDC on ${from ? "the spending account" : "the wallet address"}: ${Number(balance) / 1e7}`,
      );
      // Connected: check the transfer now, before any click asks Veil for it.
      void runChecks();
    })
    .catch((err) => {
      state.error = veilErrorMessage(err);
      log(`connect failed: ${veilErrorMessage(err)}`);
    });
});

// The send-time checks (Circle's fee, the wrapper's quote) run before the click, as the site does
// with Veil, and are kept fresh; the click opens Veil and sends at once, inside Veil's 8 seconds.
type Checked = { key: string; at: number; amount: bigint; maxFee: bigint; fee: bigint };
let checked: Checked | null = null;
let checking = false;
const transferKey = () => [wallet, recipient, amountUsdc].join("|");

async function runChecks(): Promise<void> {
  if (!wallet || checking) return;
  checking = true;
  const key = transferKey();
  const at = Date.now();
  try {
    const amount = BigInt(Math.round(Number(amountUsdc) * 1e7));
    const fees = (await (
      await fetch(
        `https://iris-api-sandbox.circle.com/v2/burn/USDC/fees/${STELLAR_DOMAIN}/${ARC_DOMAIN}?forward=true`,
      )
    ).json()) as Array<{ finalityThreshold: number; forwardFee: { high: number } }>;
    const high = fees.find((f) => f.finalityThreshold === 2000)?.forwardFee.high;
    if (high === undefined) throw new Error("Circle gave no forwarding fee");
    const maxFee = BigInt(high) * 10n; // 6-decimal units to 7-decimal stroops, as chooseMaxFee
    const quote = (await view(
      WRAPPER,
      "quote",
      nativeToScVal(amount, { type: "i128" }),
      nativeToScVal(false, { type: "bool" }),
      nativeToScVal(ARC_DOMAIN, { type: "u32" }),
      nativeToScVal(maxFee, { type: "i128" }),
    )) as { fee: bigint; net_burned: bigint; forwarded: boolean };
    if (!quote.forwarded) throw new Error("the wrapper would not forward this transfer");
    checked = { key, at, amount, maxFee, fee: quote.fee };
    state.quote = {
      amount: amount.toString(),
      fee: quote.fee.toString(),
      maxFee: maxFee.toString(),
    };
    state.button = "send";
    log(
      `checked: send ${Number(amount) / 1e7}, fee ${Number(quote.fee) / 1e7} (Circle max ${Number(maxFee) / 1e7}), burned ${Number(quote.net_burned) / 1e7}`,
    );
  } catch (err) {
    log(`check failed: ${veilErrorMessage(err)}`);
  } finally {
    checking = false;
  }
}

// Refresh before the checks expire, while the tab is in view.
setInterval(() => {
  if (wallet && document.visibilityState !== "hidden") void runChecks();
}, VEIL_CHECK_REFRESH_MS);

document.getElementById("send")?.addEventListener("click", () => {
  if (!wallet) {
    log("connect first");
    return;
  }
  const connected = wallet;
  const user = from ?? connected;
  const now = Date.now();
  const ready = checked;
  if (
    !ready ||
    veilButtonState({
      ready,
      key: transferKey(),
      now,
      typedAmount: BigInt(Math.round(Number(amountUsdc) * 1e7)),
      sendAmount: ready?.amount ?? null,
    }) !== "send"
  ) {
    // Never open Veil and then wait on slow calls: check again, and the next click sends.
    state.button = "checking";
    log("checks are not fresh; checking again");
    void runChecks();
    return;
  }
  // Opened on the click; only the latest ledger is read before the request goes.
  let session: VeilSession;
  try {
    session = openVeilWindow(APP_ID, undefined, veilOrigin);
  } catch (err) {
    log(`send: ${veilErrorMessage(err)}`);
    return;
  }
  const opened = Date.now();
  log(`one click: checks were ${opened - ready.at} ms old; Veil window opened`);
  const timed = {
    getLatestLedger: async () => {
      const l = await server.getLatestLedger();
      state.openToRequestMs = Date.now() - opened;
      log(`request goes to Veil ${state.openToRequestMs} ms after the window opened`);
      return l;
    },
  };
  (async () => {
    const started = Date.now();
    const { txHash } = await submitBridgeWithVeil(session, timed, {
      wrapperContractId: WRAPPER,
      user,
      wallet: connected,
      amount: ready.amount,
      destinationDomain: ARC_DOMAIN,
      mintRecipient: evmRecipient(recipient),
      maxFee: ready.maxFee,
      minFinalityThreshold: 2000,
      recipientNeedsAccount: false,
      recipientOwner: null,
      maxWrapperFee: ready.fee,
      ttlSeconds: 900,
      network: "testnet",
    });
    state.txHash = txHash;
    state.signedMs = Date.now() - started;
    log(`Veil sent bridge(): ${txHash}`);
    // Horizon, as the app does: stellar-sdk 13's RPC client cannot read the newer result meta.
    let status = "NOT_FOUND";
    for (let i = 0; i < 10 && status === "NOT_FOUND"; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const res = await fetch(`https://horizon-testnet.stellar.org/transactions/${txHash}`);
      if (res.ok) status = (await res.json()).successful ? "SUCCESS" : "FAILED";
    }
    state.status = status;
    log(`Stellar status: ${status}`);
  })().catch((err) => {
    session.close();
    state.error = veilErrorMessage(err);
    log(`send failed: ${veilErrorMessage(err)}`);
  });
});

log(
  `ready. veil=${veilOrigin} app=${APP_ID} wrapper=${WRAPPER} to=${recipient || "(set ?to=0x...)"} amount=${amountUsdc}`,
);
