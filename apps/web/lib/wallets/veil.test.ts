import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { encodeBridgeRequest } from "@xebra/sdk/build";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  VEIL_CONNECT_TIMEOUT_MS,
  VEIL_INVOKE_TIMEOUT_MS,
  VEIL_NEEDS_OTHER_WALLET,
  VEIL_ORIGIN,
  VEIL_WALLET_KEY,
  type VeilArg,
  VeilConnectError,
  type VeilHost,
  type VeilRequest,
  type VeilSession,
  connectVeil,
  kitForConnection,
  openVeilWindow,
  veilAppId,
  veilBridgeArgs,
  veilErrorMessage,
  veilStepProblem,
} from "./veil";

/**
 * Veil's own conversion from the popup's text arguments to contract values, copied from
 * Miracle656/veil frontend/wallet/lib/connectInvoke.ts (`scalarScVal` and `invokeArgsToScVals`,
 * main of 2026-12-05, stellar-sdk 14.6.1). The test below holds our arguments to it, so what Veil builds is checked
 * against the exact bytes the Freighter path signs.
 */
function veilScalar(type: string, value: string): xdr.ScVal {
  if (type === "address") return nativeToScVal(value, { type: "address" });
  if (type === "bool") return xdr.ScVal.scvBool(value === "true");
  if (type === "bytes") return nativeToScVal(Buffer.from(value, "hex"), { type: "bytes" });
  // Veil passes BigInt(value) for every number, which its stellar-sdk 14 accepts for u32/i32 and
  // this repo's stellar-sdk 13 does not. The encoded value is the same, so 32-bit types go in as a
  // number here.
  if (type === "u32" || type === "i32") return nativeToScVal(Number(value), { type });
  return nativeToScVal(BigInt(value), { type });
}
function veilToScVals(args: VeilArg[]): xdr.ScVal[] {
  return args.map((arg) => {
    if (arg.type === "struct") {
      return xdr.ScVal.scvMap(
        [...arg.fields]
          .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
          .map(
            (f) =>
              new xdr.ScMapEntry({
                key: xdr.ScVal.scvSymbol(f.name),
                val: veilScalar(f.type, f.value),
              }),
          ),
      );
    }
    return veilScalar(arg.type, arg.value);
  });
}

const WALLET = "CCR6YO37MPPWN2764D35MQ6RUMV23S4VNF4VT4JQSUXBVGGYKHXGFZ36";
const ARC_RECIPIENT = Uint8Array.from(
  Buffer.concat([Buffer.alloc(12), Buffer.from("ae90a0dc642b85b627a724670db0a7fe3a4c135d", "hex")]),
);

const REQUEST = {
  user: WALLET,
  amount: 50_000_000n,
  destinationDomain: 26,
  mintRecipient: ARC_RECIPIENT,
  maxFee: 2_000_000n,
  minFinalityThreshold: 2000,
  recipientNeedsAccount: false,
  recipientOwner: new Uint8Array(32),
  approvalExpirationLedger: 1_234_567,
  maxWrapperFee: 2_005_000n,
  deadline: 1_800_000_000n,
};

describe("veilBridgeArgs", () => {
  it("is one struct that Veil turns into the exact BridgeRequest the Freighter path signs", () => {
    const args = veilBridgeArgs(REQUEST);
    expect(args).toHaveLength(1);
    const [built] = veilToScVals(args);
    expect(built?.toXDR("base64")).toBe(encodeBridgeRequest(REQUEST).toXDR("base64"));
  });

  it("sends bytes as bare hex, because Veil decodes them with Buffer.from(value, 'hex')", () => {
    const [arg] = veilBridgeArgs(REQUEST);
    if (arg?.type !== "struct") throw new Error("expected a struct");
    const bytes = arg.fields.filter((f) => f.type === "bytes");
    expect(bytes.map((f) => f.name).sort()).toEqual(["mint_recipient", "recipient_owner"]);
    for (const f of bytes) expect(f.value).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses a recipient that is not 32 bytes rather than letting Veil send a short one", () => {
    expect(() => veilBridgeArgs({ ...REQUEST, mintRecipient: new Uint8Array(20) })).toThrow(
      /32 bytes/,
    );
  });

  it("names the user as an address, so the wallet's own passkey answers require_auth", () => {
    const [arg] = veilBridgeArgs(REQUEST);
    if (arg?.type !== "struct") throw new Error("expected a struct");
    expect(arg.fields.find((f) => f.name === "user")).toEqual({
      name: "user",
      type: "address",
      value: WALLET,
    });
    expect(new Address(WALLET).toString()).toBe(WALLET);
  });
});

/** A browser window as far as the client needs one: open(), message events, and the popup. */
function fakeHost() {
  const listeners = new Set<(e: MessageEvent) => void>();
  const posted: Array<{ data: unknown; origin: string }> = [];
  const popup = {
    closed: false,
    postMessage: (data: unknown, origin: string) => posted.push({ data, origin }),
    close() {
      this.closed = true;
    },
  };
  let opened: string | null = null;
  const host: VeilHost = {
    open: (url: string) => {
      opened = url;
      return popup as unknown as Window;
    },
    addEventListener: (_t: "message", fn: (e: MessageEvent) => void) => listeners.add(fn),
    removeEventListener: (_t: "message", fn: (e: MessageEvent) => void) => listeners.delete(fn),
  };
  const emit = (data: unknown, origin = VEIL_ORIGIN, source: unknown = popup) => {
    for (const fn of [...listeners]) fn({ data, origin, source } as MessageEvent);
  };
  return { host, popup, posted, emit, listeners, opened: () => opened };
}

const READY = { channel: "veil-connect", v: 1, kind: "ready" };

describe("openVeilWindow", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens Veil's connect page for our app id at once, before anything is awaited", () => {
    const f = fakeHost();
    openVeilWindow("xebra-test", f.host);
    expect(f.opened()).toBe(`${VEIL_ORIGIN}/connect?app=xebra-test`);
  });

  it("says the browser blocked the window when open() returns nothing", () => {
    const host: VeilHost = { ...fakeHost().host, open: () => null };
    expect(() => openVeilWindow("xebra", host)).toThrow(VeilConnectError);
    try {
      openVeilWindow("xebra", host);
    } catch (err) {
      expect((err as VeilConnectError).code).toBe("blocked");
    }
  });

  it("holds the request until Veil says it is ready, then posts it to Veil's origin only", async () => {
    const f = fakeHost();
    const session = openVeilWindow("xebra", f.host);
    const answer = session.send({ type: "connect" });
    expect(f.posted).toHaveLength(0);

    f.emit(READY);
    expect(f.posted).toHaveLength(1);
    const sent = f.posted[0] as { data: { request: { id: string; type: string } }; origin: string };
    expect(sent.origin).toBe(VEIL_ORIGIN);
    expect(sent.data).toMatchObject({ channel: "veil-connect", v: 1, kind: "request" });
    expect(sent.data.request.type).toBe("connect");
    expect(sent.data.request.id).toMatch(/^[0-9a-f]{32}$/);

    f.emit({
      channel: "veil-connect",
      kind: "result",
      id: sent.data.request.id,
      result: { ok: true, type: "connect", address: WALLET, network: "testnet" },
    });
    await expect(answer).resolves.toMatchObject({ address: WALLET, network: "testnet" });
  });

  it("posts at once when Veil was ready before the request was", () => {
    const f = fakeHost();
    const session = openVeilWindow("xebra", f.host);
    f.emit(READY);
    void session.send({ type: "connect" });
    expect(f.posted).toHaveLength(1);
  });

  it("ignores messages from any other origin, another window, or another request", async () => {
    const f = fakeHost();
    const session = openVeilWindow("xebra", f.host);
    const answer = session.send({ type: "connect" });
    f.emit(READY, "https://evil.example");
    f.emit(READY, VEIL_ORIGIN, {});
    expect(f.posted).toHaveLength(0);
    f.emit(READY);
    const id = (f.posted[0]?.data as { request: { id: string } }).request.id;
    const ok = { ok: true, type: "connect", address: WALLET, network: "mainnet" };
    f.emit({ channel: "veil-connect", kind: "result", id: "someone-else", result: ok });
    f.emit({ channel: "veil-connect", kind: "result", id, result: ok }, "https://evil.example");
    f.emit({ channel: "veil-connect", kind: "result", id, result: { ...ok, address: "C-real" } });
    await expect(answer).resolves.toMatchObject({ address: "C-real" });
  });

  it("rejects with Veil's code and reason when the person declines or Veil refuses", async () => {
    const f = fakeHost();
    const answer = openVeilWindow("xebra", f.host).send({ type: "connect" });
    f.emit(READY);
    const id = (f.posted[0]?.data as { request: { id: string } }).request.id;
    f.emit({
      channel: "veil-connect",
      kind: "result",
      id,
      result: { ok: false, error: "refused", reason: "Not set up for this contract." },
    });
    await expect(answer).rejects.toMatchObject({
      code: "refused",
      message: "Not set up for this contract.",
    });
  });

  it("rejects as cancelled when the person closes the window", async () => {
    vi.useFakeTimers();
    const f = fakeHost();
    const answer = openVeilWindow("xebra", f.host).send({ type: "connect" });
    f.popup.closed = true;
    vi.advanceTimersByTime(600);
    await expect(answer).rejects.toMatchObject({ code: "cancelled" });
    expect(f.listeners.size).toBe(0);
  });

  describe("when Veil never answers", () => {
    const INVOKE: VeilRequest = { type: "invoke", contract: WALLET, method: "bridge", args: [] };

    it("gives up after 5 minutes on a transfer and says the money may or may not have left", async () => {
      vi.useFakeTimers();
      const f = fakeHost();
      const answer = openVeilWindow("xebra", f.host).send(INVOKE);
      const seen = answer.catch((e: unknown) => e);
      f.emit(READY);
      await vi.advanceTimersByTimeAsync(VEIL_INVOKE_TIMEOUT_MS - 1);
      expect(f.listeners.size).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      const err = await seen;
      expect(err).toBeInstanceOf(VeilConnectError);
      expect((err as VeilConnectError).code).toBe("timeout");
      expect((err as VeilConnectError).message).toMatch(/may or may not have left/i);
      expect((err as VeilConnectError).message).toMatch(/Veil wallet's activity/);
      expect(f.listeners.size).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("waits far longer than a real passkey approval, which took about 25 seconds", () => {
      expect(VEIL_INVOKE_TIMEOUT_MS).toBe(5 * 60_000);
      expect(VEIL_INVOKE_TIMEOUT_MS).toBeGreaterThanOrEqual(10 * 25_000);
    });

    it("waits as long as the connect window of the wallet picker, so a first-time Veil user is not cut off", () => {
      // wallet-provider.tsx gives a Veil connect 300 s: someone new creates their wallet in Veil's
      // window first. The session's own limit must not fire before that.
      expect(VEIL_CONNECT_TIMEOUT_MS).toBeGreaterThanOrEqual(300_000);
    });

    it("gives up on a connect without talking about money", async () => {
      vi.useFakeTimers();
      const f = fakeHost();
      const seen = openVeilWindow("xebra", f.host)
        .send({ type: "connect" })
        .catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(VEIL_CONNECT_TIMEOUT_MS);
      const err = (await seen) as VeilConnectError;
      expect(err.code).toBe("timeout");
      expect(err.message).not.toMatch(/money|USDC|sent/i);
    });

    it("counts from when the request is sent, even if Veil never said it was ready", async () => {
      vi.useFakeTimers();
      const f = fakeHost();
      const session = openVeilWindow("xebra", f.host);
      await vi.advanceTimersByTimeAsync(VEIL_INVOKE_TIMEOUT_MS * 2);
      const seen = session.send(INVOKE).catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(VEIL_INVOKE_TIMEOUT_MS);
      expect(((await seen) as VeilConnectError).code).toBe("timeout");
    });

    it("does not time out an answer that arrives, and leaves no timer behind", async () => {
      vi.useFakeTimers();
      const f = fakeHost();
      const answer = openVeilWindow("xebra", f.host).send(INVOKE);
      f.emit(READY);
      const id = (f.posted[0]?.data as { request: { id: string } }).request.id;
      await vi.advanceTimersByTimeAsync(60_000);
      f.emit({
        channel: "veil-connect",
        v: 1,
        kind: "result",
        id,
        result: { ok: true, hash: "h" },
      });
      await expect(answer).resolves.toMatchObject({ ok: true });
      expect(vi.getTimerCount()).toBe(0);
    });

    it("still reports a closed window as cancelled, not as a timeout", async () => {
      vi.useFakeTimers();
      const f = fakeHost();
      const answer = openVeilWindow("xebra", f.host).send(INVOKE);
      const seen = answer.catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(30_000);
      f.popup.closed = true;
      await vi.advanceTimersByTimeAsync(600);
      expect(((await seen) as VeilConnectError).code).toBe("cancelled");
      expect(vi.getTimerCount()).toBe(0);
    });

    it("ignores a late answer after it has given up", async () => {
      vi.useFakeTimers();
      const f = fakeHost();
      const seen = openVeilWindow("xebra", f.host)
        .send(INVOKE)
        .catch((e: unknown) => e);
      f.emit(READY);
      const id = (f.posted[0]?.data as { request: { id: string } }).request.id;
      await vi.advanceTimersByTimeAsync(VEIL_INVOKE_TIMEOUT_MS);
      await seen;
      expect(() =>
        f.emit({ channel: "veil-connect", v: 1, kind: "result", id, result: { ok: true } }),
      ).not.toThrow();
    });
  });

  it("closes the window and stops listening when the app gives up before sending", () => {
    const f = fakeHost();
    const session = openVeilWindow("xebra", f.host);
    session.close();
    expect(f.popup.closed).toBe(true);
    expect(f.listeners.size).toBe(0);
  });
});

describe("veilErrorMessage", () => {
  it("tells a person what happened and what to do, for each of Veil's codes", () => {
    expect(veilErrorMessage(new VeilConnectError("blocked", "x"))).toMatch(/allow pop-ups/i);
    // Closing the window after approving does not stop a transfer Veil already sent.
    const closed = veilErrorMessage(new VeilConnectError("cancelled", "x"));
    expect(closed).toMatch(/If you had not approved yet, nothing was sent/);
    expect(closed).toMatch(/check your Veil wallet's activity/);
    expect(veilErrorMessage(new VeilConnectError("refused", "Veil says no."))).toContain(
      "Veil says no.",
    );
    // A silent Veil is not a closed window: we say we have not heard, and that the money may have left.
    const silent = veilErrorMessage(new VeilConnectError("timeout", "We haven't heard from Veil."));
    expect(silent).toBe("We haven't heard from Veil.");
  });

  it("passes Veil's refusal on without claiming nothing was sent, since a refusal can follow a payment", () => {
    expect(veilErrorMessage(new VeilConnectError("refused", "Veil says no."))).not.toMatch(
      /nothing was sent/i,
    );
  });
});

describe("veilAppId", () => {
  it("uses the test entry on testnet, which Veil answers from http://localhost:3000", () => {
    expect(veilAppId("mainnet")).toBe("xebra");
    expect(veilAppId("testnet")).toBe("xebra-test");
  });
});

describe("veilStepProblem", () => {
  it("names the wallets that can do a step Veil cannot, and is silent for any other wallet", () => {
    expect(veilStepProblem({ walletKey: VEIL_WALLET_KEY })).toBe(VEIL_NEEDS_OTHER_WALLET);
    expect(VEIL_NEEDS_OTHER_WALLET).toMatch(/Freighter or LOBSTR/);
    expect(veilStepProblem({ walletKey: "stellar:freighter" })).toBeNull();
    expect(veilStepProblem(null)).toBeNull();
  });
});

function answering(result: Record<string, unknown>): VeilSession {
  return { send: vi.fn(async () => result), close: vi.fn() };
}

describe("connectVeil", () => {
  it("connects the wallet's C… address as a Stellar wallet", async () => {
    const c = await connectVeil(
      answering({ ok: true, address: WALLET, network: "mainnet" }),
      "mainnet",
    );
    expect(c).toEqual({
      family: "stellar",
      walletKey: VEIL_WALLET_KEY,
      walletName: "Veil",
      address: WALLET,
    });
  });

  it("refuses a wallet on the other network and says how to fix it", async () => {
    await expect(
      connectVeil(answering({ ok: true, address: WALLET, network: "testnet" }), "mainnet"),
    ).rejects.toThrow(/Veil wallet is on Testnet.*Mainnet/);
  });

  it("refuses an answer that is not a wallet address", async () => {
    await expect(
      connectVeil(answering({ ok: true, address: "GABC", network: "mainnet" }), "mainnet"),
    ).rejects.toThrow(VeilConnectError);
  });
});

describe("kitForConnection", () => {
  const kit = {
    signTransaction: vi.fn(async (_xdr: string, _opts: object) => ({ signedTxXdr: "signed" })),
    getAddress: vi.fn(),
  };

  it("passes the kit through for an extension wallet", async () => {
    const k = kitForConnection(kit, { walletKey: "stellar:freighter" });
    await expect(k.signTransaction("xdr", {})).resolves.toEqual({ signedTxXdr: "signed" });
  });

  it("refuses to sign through an extension while Veil is the connected wallet", async () => {
    const k = kitForConnection(kit, { walletKey: VEIL_WALLET_KEY });
    await expect(k.signTransaction("xdr-2", {})).rejects.toThrow(VEIL_NEEDS_OTHER_WALLET);
    expect(kit.signTransaction).not.toHaveBeenCalledWith("xdr-2", {});
  });
});
