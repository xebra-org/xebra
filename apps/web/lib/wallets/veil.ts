/**
 * Veil Connect: a person's Veil wallet (a passkey smart wallet on Stellar, a `C…` contract address)
 * used from this site through Veil's own window.
 *
 * Veil's popup at app.useveilapp.xyz/connect holds the passkey; this page never sees a key and
 * never hands Veil a transaction. It sends a typed request by `postMessage`, the person reads it in
 * Veil's window and approves with their passkey, and Veil builds, signs, sends and answers with the
 * hash. The protocol is Veil's `connect.js` (pilot, version 1), written out here rather than loaded
 * from their server, so no third-party script runs on a page that moves money.
 *
 * Veil answers only to the origins listed for an app id in its own code
 * (frontend/wallet/lib/connect.ts): `xebra` is https://xebra.exchange, `xebra-test` is
 * http://localhost:3000. `invoke()` is refused for any contract not listed for that app id on the
 * network the wallet is on, so listing is Veil's decision, not ours.
 *
 * This file imports nothing from the app's config, so the testnet check in
 * scripts/veil-connect-testnet can run the exact same code.
 */

import type { Connection, WalletEntry } from "./types";

export const VEIL_ORIGIN = "https://app.useveilapp.xyz";
export const VEIL_WALLET_KEY = "stellar:veil";
/**
 * Our app id in Veil's registry for a network. `xebra` is answered only from https://xebra.exchange
 * on mainnet; `xebra-test` only from http://localhost:3000 on Stellar testnet, so a testnet build of
 * the site (and scripts/veil-connect-testnet) can run the same flow locally.
 */
export function veilAppId(network: "mainnet" | "testnet"): string {
  return network === "testnet" ? "xebra-test" : "xebra";
}

/** Said before any step Veil cannot do here: a claim, or a NEAR Intents send from Stellar. */
export const VEIL_NEEDS_OTHER_WALLET =
  "This step needs Freighter or LOBSTR. Veil can only send transfers from Stellar on this site. Connect Freighter or LOBSTR, then try again.";

/** {@link VEIL_NEEDS_OTHER_WALLET} when Veil is the connected Stellar wallet, otherwise null. */
export function veilStepProblem(
  connection: Pick<Connection, "walletKey"> | null | undefined,
): string | null {
  return connection?.walletKey === VEIL_WALLET_KEY ? VEIL_NEEDS_OTHER_WALLET : null;
}

/** Veil's own mark, from its SDK. Inline so listing the wallet loads nothing from Veil. */
export const VEIL_ICON =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA5NiA5NiIgd2lkdGg9Ijk2IiBoZWlnaHQ9Ijk2IiByb2xlPSJpbWciIGFyaWEtbGFiZWw9IlZlaWwiPgogIDxyZWN0IHdpZHRoPSI5NiIgaGVpZ2h0PSI5NiIgcng9IjIyIiBmaWxsPSIjMEYwRjBGIi8+CiAgPHJlY3QgeD0iMjIiIHk9IjI2IiB3aWR0aD0iNTIiIGhlaWdodD0iMTIiIHJ4PSI2IiBmaWxsPSIjRkREQTI0Ii8+CiAgPHJlY3QgeD0iMjgiIHk9IjQ0IiB3aWR0aD0iNDAiIGhlaWdodD0iMTIiIHJ4PSI2IiBmaWxsPSIjRkREQTI0IiBvcGFjaXR5PSIwLjYyIi8+CiAgPHJlY3QgeD0iMzQiIHk9IjYyIiB3aWR0aD0iMjgiIGhlaWdodD0iMTIiIHJ4PSI2IiBmaWxsPSIjRkREQTI0IiBvcGFjaXR5PSIwLjM0Ii8+Cjwvc3ZnPgo=";

/** Veil in the wallet list. Nothing to install: the wallet lives in Veil's own window. */
export const VEIL_ENTRY: WalletEntry = {
  key: VEIL_WALLET_KEY,
  family: "stellar",
  name: "Veil",
  icon: VEIL_ICON,
  installed: true,
};
const CHANNEL = "veil-connect";
const VERSION = 1;

export type VeilScalarType =
  | "address"
  | "bool"
  | "u32"
  | "i32"
  | "u64"
  | "i64"
  | "u128"
  | "i128"
  | "string"
  | "symbol"
  | "bytes";

/** One argument as Veil carries it: text values, numbers as strings, bytes as bare hex. */
export type VeilArg =
  | { type: VeilScalarType; value: string }
  | { type: "struct"; fields: Array<{ name: string; type: VeilScalarType; value: string }> };

export type VeilRequest =
  | { type: "connect" }
  | { type: "invoke"; contract: string; method: string; args: VeilArg[] };

export type VeilErrorCode = "cancelled" | "refused" | "blocked" | "timeout";

/**
 * How long we wait for Veil's answer to a transfer before saying we have not heard from it.
 *
 * A real approval took about 25 seconds from the click to the answer (unlock, read, passkey, Veil
 * signs and submits). Five minutes is twelve times that, room for a slow unlock or a careful read,
 * and it is the lifetime of the allowance we ask Veil for (60 ledgers, VEIL_APPROVAL_TTL_LEDGERS):
 * past it a late approval can no longer move the money. Without a limit a Veil window that lost its
 * network, or never loaded, would leave the form waiting for ever.
 */
export const VEIL_INVOKE_TIMEOUT_MS = 5 * 60_000;
/**
 * Asking for the address moves no money. Someone new to Veil creates their wallet in its window
 * first, which takes longer than an unlock and a tap, so this matches the five minutes the wallet
 * picker (components/wallet/wallet-provider.tsx) gives a Veil connect: the session's limit must
 * not fire before the picker's.
 */
export const VEIL_CONNECT_TIMEOUT_MS = 5 * 60_000;

const NO_ANSWER_CONNECT = "We haven't heard from Veil. Close the Veil window, then connect again.";
const NO_ANSWER_INVOKE =
  "We haven't heard from Veil. Your USDC may or may not have left your Veil wallet. Check your Veil wallet's activity before sending again.";

export class VeilConnectError extends Error {
  readonly code: VeilErrorCode;
  constructor(code: VeilErrorCode, message: string) {
    super(message);
    this.name = "VeilConnectError";
    this.code = code;
  }
}

/** The part of `window` the client uses, so tests can stand in for the browser. */
export interface VeilHost {
  open(url: string, target: string, features: string): Window | null;
  addEventListener(type: "message", fn: (e: MessageEvent) => void): void;
  removeEventListener(type: "message", fn: (e: MessageEvent) => void): void;
}

export interface VeilSession {
  /** Sends one request once Veil's window says it is listening; resolves with Veil's answer. */
  send(request: VeilRequest): Promise<Record<string, unknown>>;
  /** Closes the window and stops listening, for when the app decides not to ask after all. */
  close(): void;
}

function newId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Opens Veil's window now, and returns a session to send the request through later.
 *
 * The window must open in the same task as the person's click, or the browser blocks it, while the
 * request is often only known after a few network checks. So the two are split: open on the click,
 * send when ready. Veil waits about 8 seconds for the request before telling the person nothing
 * came, so whatever runs between the two must be quick.
 */
export function openVeilWindow(
  appId: string,
  host: VeilHost = window as unknown as VeilHost,
  /** Veil's origin. The site always uses Veil's own; only the testnet check passes another. */
  veilOrigin: string = VEIL_ORIGIN,
): VeilSession {
  const popup = host.open(
    `${veilOrigin}/connect?app=${encodeURIComponent(appId)}`,
    "veil-connect",
    "popup,width=440,height=720",
  );
  if (!popup) {
    throw new VeilConnectError(
      "blocked",
      "The browser blocked the Veil window. Allow pop-ups for this site, then try again.",
    );
  }

  let ready = false;
  let pending: {
    request: VeilRequest & { id: string };
    resolve: (v: Record<string, unknown>) => void;
    reject: (e: Error) => void;
  } | null = null;
  let watch: ReturnType<typeof setInterval> | undefined;
  let giveUp: ReturnType<typeof setTimeout> | undefined;

  const post = () => {
    if (!ready || !pending) return;
    popup.postMessage(
      { channel: CHANNEL, v: VERSION, kind: "request", request: pending.request },
      veilOrigin,
    );
  };

  const stop = () => {
    host.removeEventListener("message", onMessage);
    if (watch !== undefined) clearInterval(watch);
    watch = undefined;
    if (giveUp !== undefined) clearTimeout(giveUp);
    giveUp = undefined;
  };

  const finish = (fn: () => void) => {
    stop();
    fn();
    pending = null;
  };

  function onMessage(event: MessageEvent) {
    // The browser vouches for origin and source; nothing inside the message does.
    if (event.origin !== veilOrigin || event.source !== popup) return;
    const data = event.data as {
      channel?: unknown;
      kind?: unknown;
      id?: unknown;
      result?: unknown;
    };
    if (!data || data.channel !== CHANNEL) return;
    if (data.kind === "ready") {
      // As connect.js does, answer every "ready" with the request: a reloaded window asks again,
      // and the same id twice is one request.
      ready = true;
      post();
      return;
    }
    if (data.kind === "result" && pending && data.id === pending.request.id) {
      const result = (data.result ?? {}) as Record<string, unknown>;
      const p = pending;
      if (result.ok === true) finish(() => p.resolve(result));
      else {
        const code = result.error === "cancelled" ? "cancelled" : "refused";
        const reason =
          typeof result.reason === "string" && result.reason
            ? result.reason
            : "Veil did not complete the request.";
        finish(() => p.reject(new VeilConnectError(code, reason)));
      }
    }
  }
  host.addEventListener("message", onMessage);

  // The person can simply close the window.
  watch = setInterval(() => {
    if (!popup.closed) return;
    const p = pending;
    if (p) finish(() => p.reject(new VeilConnectError("cancelled", "The Veil window was closed.")));
    else stop();
  }, 500);

  return {
    send(request) {
      return new Promise((resolve, reject) => {
        if (popup.closed) {
          stop();
          reject(new VeilConnectError("cancelled", "The Veil window was closed."));
          return;
        }
        const p = { request: { ...request, id: newId() }, resolve, reject };
        pending = p;
        // Veil may never answer: it lost its network, or never loaded. The person would otherwise be
        // left looking at a form that waits for ever.
        const invoke = request.type === "invoke";
        giveUp = setTimeout(
          () =>
            finish(() =>
              p.reject(
                new VeilConnectError("timeout", invoke ? NO_ANSWER_INVOKE : NO_ANSWER_CONNECT),
              ),
            ),
          invoke ? VEIL_INVOKE_TIMEOUT_MS : VEIL_CONNECT_TIMEOUT_MS,
        );
        post();
      });
    },
    close() {
      stop();
      pending = null;
      try {
        popup.close();
      } catch {
        /* already gone */
      }
    },
  };
}

/** Asks for the wallet's address. `network` is the network the wallet is on right now. */
export async function veilConnect(
  session: VeilSession,
): Promise<{ address: string; network: string }> {
  const r = await session.send({ type: "connect" });
  if (typeof r.address !== "string" || !/^C[A-Z2-7]{55}$/.test(r.address)) {
    throw new VeilConnectError("refused", "Veil did not share a wallet address.");
  }
  return { address: r.address, network: typeof r.network === "string" ? r.network : "" };
}

/**
 * Connects a Veil wallet as the Stellar wallet. Refuses a wallet on the other network, since the
 * same `C…` address means a different wallet there and every read and send would be wrong.
 */
export async function connectVeil(
  session: VeilSession,
  expected: "mainnet" | "testnet",
): Promise<Connection> {
  const { address, network } = await veilConnect(session);
  if (network !== expected) {
    const name = (n: string) => (n === "testnet" ? "Testnet" : n === "mainnet" ? "Mainnet" : n);
    throw new Error(
      `Your Veil wallet is on ${name(network) || "another network"}. Switch it to ${name(expected)} in Veil, then connect again.`,
    );
  }
  return { family: "stellar", walletKey: VEIL_WALLET_KEY, walletName: "Veil", address };
}

/**
 * The kit the rest of the site signs Stellar transactions with, given who is connected.
 *
 * Veil signs only what it builds itself (a call to a contract listed for our app), so a page that
 * hands a ready transaction to the kit cannot be finished with Veil. Without this, such a page
 * would ask whichever extension the kit last used to sign for Veil's `C…` address and fail with
 * that extension's error. The bridge form sends with Veil before it would reach the kit.
 */
export function kitForConnection<
  K extends { signTransaction: (...a: never[]) => Promise<unknown> },
>(kit: K, connection: Pick<Connection, "walletKey"> | null | undefined): K {
  if (connection?.walletKey !== VEIL_WALLET_KEY) return kit;
  return new Proxy(kit, {
    get(target, prop, receiver) {
      if (prop === "signTransaction") {
        return async () => {
          throw new Error(VEIL_NEEDS_OTHER_WALLET);
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

function hex32(bytes: Uint8Array, name: string): string {
  if (bytes.length !== 32) throw new Error(`${name} must be 32 bytes`);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The wrapper's `bridge(req: BridgeRequest)` argument as Veil carries it: one struct, every field
 * typed as the contract declares it (packages/sdk encodeBridgeRequest is the reference). Veil sorts
 * the fields and builds the map itself; veil.test.ts holds the result to the SDK's bytes.
 */
export function veilBridgeArgs(req: {
  user: string;
  amount: bigint;
  destinationDomain: number;
  mintRecipient: Uint8Array;
  maxFee: bigint;
  minFinalityThreshold: number;
  recipientNeedsAccount: boolean;
  recipientOwner: Uint8Array;
  approvalExpirationLedger: number;
  maxWrapperFee: bigint;
  deadline: bigint;
}): VeilArg[] {
  return [
    {
      type: "struct",
      fields: [
        { name: "user", type: "address", value: req.user },
        { name: "amount", type: "i128", value: req.amount.toString() },
        { name: "destination_domain", type: "u32", value: String(req.destinationDomain) },
        { name: "mint_recipient", type: "bytes", value: hex32(req.mintRecipient, "mintRecipient") },
        { name: "max_fee", type: "i128", value: req.maxFee.toString() },
        { name: "min_finality_threshold", type: "u32", value: String(req.minFinalityThreshold) },
        { name: "recipient_needs_account", type: "bool", value: String(req.recipientNeedsAccount) },
        {
          name: "recipient_owner",
          type: "bytes",
          value: hex32(req.recipientOwner, "recipientOwner"),
        },
        {
          name: "approval_expiration_ledger",
          type: "u32",
          value: String(req.approvalExpirationLedger),
        },
        { name: "max_wrapper_fee", type: "i128", value: req.maxWrapperFee.toString() },
        { name: "deadline", type: "u64", value: req.deadline.toString() },
      ],
    },
  ];
}

/** What to show a person for a Veil failure: what happened and what to do. */
export function veilErrorMessage(err: unknown): string {
  if (err instanceof VeilConnectError) {
    if (err.code === "blocked") {
      return "The browser blocked the Veil window. Allow pop-ups for this site, then try again.";
    }
    if (err.code === "cancelled") {
      return "The Veil window closed before Veil answered. If you had not approved yet, nothing was sent. If you had, check your Veil wallet's activity before sending again.";
    }
    if (err.code === "timeout") return err.message;
    // Veil's own reason, as given: a refusal can come after Veil sent something (its payment step),
    // so this page cannot add that nothing moved.
    return `Veil did not approve this: ${err.message}`;
  }
  return err instanceof Error ? err.message : String(err);
}
