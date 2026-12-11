import { APPROVAL_TTL_LEDGERS } from "@xebra/sdk/build";
import { describe, expect, it, vi } from "vitest";
import {
  VEIL_APPROVAL_TTL_LEDGERS,
  VEIL_CHECKS_VALID_MS,
  VEIL_CHECK_DEBOUNCE_MS,
  VEIL_CHECK_IDLE_MS,
  VEIL_CHECK_REFRESH_MS,
  VEIL_CHECK_TIMEOUT_MS,
  VEIL_MAX_SEND,
  VeilAnswerMismatchError,
  VeilCheckTimeoutError,
  VeilNotAskedError,
  checkVeilMoney,
  submitBridgeWithVeil,
  veilAmountProblem,
  veilBackgroundCheckError,
  veilButtonState,
  veilCheckDelay,
  veilCheckStopError,
  veilChecksPausedForIdle,
  veilChecksStillValid,
  veilMoneyAfterClose,
  veilNetworkTime,
  veilSendError,
  withVeilCheckTimeout,
} from "./veil-bridge";
import { VeilConnectError, type VeilRequest, type VeilSession } from "./wallets/veil";

const WRAPPER = "CBFPNKGW74AVIC6JKUABIRWI2B4ZJWPSJTVGQD2VTMGCK3BSRR2AW7JC";
const WALLET = "CCR6YO37MPPWN2764D35MQ6RUMV23S4VNF4VT4JQSUXBVGGYKHXGFZ36";
const HASH = "a".repeat(64);
const NOW = 1_800_000_000_000;

function session(result: Record<string, unknown>) {
  const sent: VeilRequest[] = [];
  const s: VeilSession = {
    send: vi.fn(async (r: VeilRequest) => {
      sent.push(r);
      return result;
    }),
    close: vi.fn(),
  };
  return { s, sent };
}

const server = { getLatestLedger: vi.fn(async () => ({ sequence: 1000 })) };

const PARAMS = {
  wrapperContractId: WRAPPER,
  user: WALLET,
  amount: 50_000_000n,
  destinationDomain: 26,
  mintRecipient: new Uint8Array(32).fill(1),
  maxFee: 2_000_000n,
  minFinalityThreshold: 2000,
  recipientNeedsAccount: false,
  recipientOwner: null,
  maxWrapperFee: 2_005_000n,
  ttlSeconds: 900,
  network: "testnet" as const,
};

const OK = {
  ok: true,
  type: "invoke",
  hash: HASH,
  contract: WRAPPER,
  method: "bridge",
  signer: WALLET,
  network: "testnet",
};

describe("submitBridgeWithVeil", () => {
  it("asks Veil for one bridge() call on the wrapper and returns the hash Veil sent", async () => {
    const { s, sent } = session(OK);
    await expect(submitBridgeWithVeil(s, server, PARAMS, NOW)).resolves.toEqual({ txHash: HASH });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: "invoke", contract: WRAPPER, method: "bridge" });
  });

  it("ends Circle's allowance inside the wrapper's window and Veil's cap, counted from the latest ledger", async () => {
    const { s, sent } = session(OK);
    await submitBridgeWithVeil(s, server, PARAMS, NOW);
    const req = sent[0];
    if (req?.type !== "invoke" || req.args[0]?.type !== "struct")
      throw new Error("expected a struct");
    const field = (n: string) =>
      req.args[0]?.type === "struct"
        ? req.args[0].fields.find((f) => f.name === n)?.value
        : undefined;
    // The wrapper refuses an allowance further out than its own window (Error #37), Veil one
    // past 150 ledgers: the smaller of the two must win.
    expect(VEIL_APPROVAL_TTL_LEDGERS).toBeLessThanOrEqual(APPROVAL_TTL_LEDGERS);
    expect(VEIL_APPROVAL_TTL_LEDGERS).toBeLessThanOrEqual(150);
    expect(field("approval_expiration_ledger")).toBe(String(1000 + VEIL_APPROVAL_TTL_LEDGERS));
    expect(field("deadline")).toBe(String(NOW / 1000 + 900));
    expect(field("recipient_owner")).toBe("0".repeat(64));
  });

  it("refuses an answer for another contract, method or wallet instead of tracking the wrong hash", async () => {
    for (const bad of [
      { ...OK, contract: "COTHER" },
      { ...OK, method: "approve" },
      { ...OK, signer: "CSOMEONEELSE" },
      { ...OK, hash: "not-a-hash" },
      { ...OK, network: "mainnet" },
      { ...OK, network: undefined },
    ]) {
      const { s } = session(bad);
      await expect(submitBridgeWithVeil(s, server, PARAMS, NOW)).rejects.toBeInstanceOf(
        VeilAnswerMismatchError,
      );
    }
  });

  it("keeps the hash Veil gave when the answer does not match, so the person can look it up", async () => {
    const { s } = session({ ...OK, network: "mainnet" });
    const err = await submitBridgeWithVeil(s, server, PARAMS, NOW).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(VeilAnswerMismatchError);
    expect((err as VeilAnswerMismatchError).txHash).toBe(HASH);
    const { s: s2 } = session({ ...OK, contract: "COTHER", hash: "nope" });
    const err2 = await submitBridgeWithVeil(s2, server, PARAMS, NOW).catch((e: unknown) => e);
    expect((err2 as VeilAnswerMismatchError).txHash).toBeUndefined();
  });

  it("checks the request before opening anything on the network", async () => {
    const { s } = session(OK);
    await expect(submitBridgeWithVeil(s, server, { ...PARAMS, amount: 0n }, NOW)).rejects.toThrow(
      /more than zero\. Nothing was sent/,
    );
    await expect(
      submitBridgeWithVeil(s, server, { ...PARAMS, ttlSeconds: 4000 }, NOW),
    ).rejects.toMatchObject({
      name: "VeilNotAskedError",
      detail: expect.stringMatching(/ttlSeconds/),
    });
    expect(s.send).not.toHaveBeenCalled();
  });
});

describe("veilSendError", () => {
  it("treats a mismatched answer as money that may have moved: the hash, and no Send again", () => {
    const e = veilSendError(new VeilAnswerMismatchError(HASH));
    expect(e.funds).toBe("uncertain");
    expect(e.txHash).toBe(HASH);
    expect(e.steps.join(" ")).not.toMatch(/send again/i);
    expect(`${e.title} ${e.body}`).not.toMatch(/didn't go through|nothing was sent/i);
  });

  it("does not promise that nothing moved when Veil refuses", () => {
    const e = veilSendError(new VeilConnectError("refused", "The payment did not go through."));
    expect(e.body).toContain("The payment did not go through.");
    expect(e.body).not.toMatch(/nothing was sent/i);
    expect(e.funds).toBe("uncertain");
  });

  it("knows a blocked window sent nothing", () => {
    const e = veilSendError(new VeilConnectError("blocked", "x"));
    expect(e.funds).toBe("unmoved");
    expect(e.body).toMatch(/allow pop-ups/i);
  });

  it("says a closed window may or may not have sent", () => {
    expect(veilSendError(new VeilConnectError("cancelled", "x")).funds).toBe("uncertain");
  });
});

describe("a Veil window that closed", () => {
  const AMOUNT = 20_000_000n;
  const closed = new VeilConnectError("cancelled", "The Veil window was closed.");

  it("never prints the check-your-activity sentence twice", () => {
    for (const money of [undefined, "unknown"] as const) {
      const e = veilSendError(closed, money);
      const all = `${e.title} ${e.body} ${e.steps.join(" ")}`;
      expect(all.match(/Veil wallet's activity/gi)?.length ?? 0).toBeLessThanOrEqual(1);
    }
  });

  it("says nothing was sent when the balance in Veil did not change", () => {
    const e = veilSendError(closed, "unmoved");
    expect(e.title).toBe("Veil didn't send the transfer");
    // Said only after the whole time a sent transfer could still go through.
    expect(e.body).toMatch(/hadn't gone down after 2 minutes/i);
    expect(e.body).toMatch(/nothing was sent/i);
    expect(e.funds).not.toBe("uncertain");
    expect(e.steps.join(" ")).not.toMatch(/activity/i);
  });

  it("says the money may have left when the balance dropped, and not to send again", () => {
    const e = veilSendError(closed, "moved");
    expect(e.funds).toBe("uncertain");
    expect(e.body).toMatch(/went down/i);
    expect(e.steps.join(" ")).toMatch(/activity/i);
    expect(e.steps.join(" ")).toMatch(/before you send again|don't send again/i);
  });

  it("stays uncertain when the balance could not be read", () => {
    const e = veilSendError(closed, "unknown");
    expect(e.funds).toBe("uncertain");
    expect(e.body).toMatch(/couldn't tell from your balance/i);
    expect(e.steps.join(" ")).toMatch(/check your veil wallet's activity before sending again/i);
  });

  it("keeps Veil's own refusal text out of the headline when it is raw, and in the details", () => {
    const raw = "Re-simulation (enforce mode) failed: HostError: Error(Auth, InvalidAction)";
    const e = veilSendError(new VeilConnectError("refused", raw), "unmoved");
    expect(`${e.title} ${e.body}`).not.toMatch(/HostError|Error\(Auth|enforce mode/);
    expect(e.detail).toContain(raw);
    expect(e.body).toMatch(/nothing was sent/i);
  });

  it("still shows a plain sentence from Veil", () => {
    const e = veilSendError(new VeilConnectError("refused", "The payment did not go through."));
    expect(e.body).toContain("The payment did not go through.");
    expect(e.funds).toBe("uncertain");
  });

  describe("veilMoneyAfterClose", () => {
    it("moved when the balance fell by the amount or more", () => {
      expect(veilMoneyAfterClose(50_000_000n, 30_000_000n, AMOUNT)).toBe("moved");
      expect(veilMoneyAfterClose(50_000_000n, 29_000_000n, AMOUNT)).toBe("moved");
    });
    it("unmoved when the balance is the same", () => {
      expect(veilMoneyAfterClose(50_000_000n, 50_000_000n, AMOUNT)).toBe("unmoved");
    });
    it("unknown when the balance rose: a deposit can hide a transfer", () => {
      expect(veilMoneyAfterClose(50_000_000n, 60_000_000n, AMOUNT)).toBe("unknown");
    });
    it("unknown on a partial drop or an unread balance", () => {
      expect(veilMoneyAfterClose(50_000_000n, 45_000_000n, AMOUNT)).toBe("unknown");
      expect(veilMoneyAfterClose(null, 50_000_000n, AMOUNT)).toBe("unknown");
      expect(veilMoneyAfterClose(50_000_000n, null, AMOUNT)).toBe("unknown");
    });
  });

  describe("checkVeilMoney", () => {
    const START = 1_800_000_000_000;
    const BEFORE = 50_000_000n;

    /**
     * A clock that only moves when the check sleeps. `balance` is read at the seconds since the
     * window closed; the network's clock runs `skewMs` behind (negative: ahead of) the device's.
     */
    function world(balance: (s: number) => bigint, skewMs = 0) {
      let t = START;
      const seconds = () => (t - START) / 1000;
      return {
        seconds,
        read: vi.fn(async () => balance(seconds())),
        opts: {
          now: () => t,
          sleep: vi.fn(async (ms: number) => {
            t += ms;
          }),
          networkTime: vi.fn(async () => t - skewMs),
        },
      };
    }

    it("says unmoved only once Veil's transaction can no longer go through", async () => {
      const w = world(() => BEFORE);
      await expect(checkVeilMoney(w.read, BEFORE, AMOUNT, w.opts)).resolves.toBe("unmoved");
      // Veil gives its transaction 90 seconds; 30 more cover the last ledger and a slow node.
      expect(w.seconds()).toBeGreaterThanOrEqual(120);
    });

    it("sees a transfer that lands long after the window closed", async () => {
      const w = world((s) => (s < 60 ? BEFORE : BEFORE - AMOUNT));
      await expect(checkVeilMoney(w.read, BEFORE, AMOUNT, w.opts)).resolves.toBe("moved");
      expect(w.seconds()).toBeLessThan(90);
    });

    it("is unknown, never unmoved, when a deposit arrived meanwhile", async () => {
      const w = world(() => BEFORE + 10_000_000n);
      await expect(checkVeilMoney(w.read, BEFORE, AMOUNT, w.opts)).resolves.toBe("unknown");
    });

    it("stays unknown when a deposit was later offset by a transfer", async () => {
      const w = world((s) => (s >= 20 && s < 40 ? BEFORE + AMOUNT : BEFORE));
      await expect(checkVeilMoney(w.read, BEFORE, AMOUNT, w.opts)).resolves.toBe("unknown");
    });

    it("waits for the network's clock when the device's runs ahead", async () => {
      const w = world(() => BEFORE, 60_000);
      await expect(checkVeilMoney(w.read, BEFORE, AMOUNT, w.opts)).resolves.toBe("unmoved");
      expect(w.seconds()).toBeGreaterThanOrEqual(180);
    });

    it("gives up as unknown when the network's clock never catches up, or cannot be read", async () => {
      const far = world(() => BEFORE, 600_000);
      await expect(checkVeilMoney(far.read, BEFORE, AMOUNT, far.opts)).resolves.toBe("unknown");
      const blind = world(() => BEFORE);
      blind.opts.networkTime.mockRejectedValue(new Error("horizon down"));
      await expect(checkVeilMoney(blind.read, BEFORE, AMOUNT, blind.opts)).resolves.toBe("unknown");
      expect(blind.seconds()).toBeLessThanOrEqual(240);
    });

    it("keeps waiting out the window without a balance from before, then says unknown", async () => {
      const w = world(() => BEFORE);
      await expect(checkVeilMoney(w.read, null, AMOUNT, w.opts)).resolves.toBe("unknown");
      // The form stays busy for the whole time the transfer could still go through.
      expect(w.seconds()).toBeGreaterThanOrEqual(120);
    });

    it("is not put off by one failed read, but is unknown when none succeeds at the end", async () => {
      const once = world(() => BEFORE);
      once.read.mockRejectedValueOnce(new Error("rpc down"));
      await expect(checkVeilMoney(once.read, BEFORE, AMOUNT, once.opts)).resolves.toBe("unmoved");
      const down = world((s) => {
        if (s > 30) throw new Error("rpc down");
        return BEFORE;
      });
      await expect(checkVeilMoney(down.read, BEFORE, AMOUNT, down.opts)).resolves.toBe("unknown");
    });

    it("does not hang on a balance read that never answers", async () => {
      const w = world(() => BEFORE);
      w.read.mockImplementation(() => new Promise<bigint>(() => {}));
      await expect(
        checkVeilMoney(w.read, BEFORE, AMOUNT, { ...w.opts, readTimeoutMs: 1 }),
      ).resolves.toBe("unknown");
    });
  });
});

describe("veilNetworkTime", () => {
  const answer = (status: number, body: unknown) =>
    (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

  it("is the close time of the latest ledger, in ms", async () => {
    const body = { _embedded: { records: [{ closed_at: "2026-12-10T19:34:16Z" }] } };
    await expect(veilNetworkTime("https://h.example", answer(200, body))).resolves.toBe(
      Date.parse("2026-12-10T19:34:16Z"),
    );
  });

  it("throws rather than guess when Horizon fails or answers something else", async () => {
    await expect(veilNetworkTime("https://h.example", answer(503, {}))).rejects.toThrow();
    await expect(veilNetworkTime("https://h.example", answer(200, {}))).rejects.toThrow();
  });
});

describe("a Veil that never answers", () => {
  const silent = () =>
    veilSendError(
      new VeilConnectError(
        "timeout",
        "We haven't heard from Veil. Your USDC may or may not have left your Veil wallet.",
      ),
    );

  it("says we haven't heard from Veil, that the money may or may not have left, and to check Veil", () => {
    const e = silent();
    expect(e.title).toBe("We haven't heard from Veil");
    expect(e.body).toMatch(/may or may not have left/i);
    expect(e.funds).toBe("uncertain");
    expect(e.steps.join(" ")).toMatch(/Veil wallet's activity/);
  });

  it("offers no Send again step and never claims nothing was sent", () => {
    const e = silent();
    expect(`${e.title} ${e.body} ${e.steps.join(" ")}`).not.toMatch(
      /send again|try again|nothing was sent|nothing has been sent/i,
    );
    expect(e.txHash).toBeUndefined();
  });
});

describe("withVeilCheckTimeout", () => {
  it("passes the answer through when the checks finish in time", async () => {
    await expect(withVeilCheckTimeout(Promise.resolve("ok"), 1000)).resolves.toBe("ok");
  });

  it("passes the failure through when the checks fail in time", async () => {
    await expect(
      withVeilCheckTimeout(Promise.reject(new TypeError("Failed to fetch")), 1000),
    ).rejects.toThrow("Failed to fetch");
  });

  it("gives up on checks that never finish, so the page can say so and try again", async () => {
    vi.useFakeTimers();
    try {
      const hung = new Promise<never>(() => {});
      const seen = withVeilCheckTimeout(hung, VEIL_CHECK_TIMEOUT_MS).catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(VEIL_CHECK_TIMEOUT_MS);
      expect(await seen).toBeInstanceOf(VeilCheckTimeoutError);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves no timer behind once the checks have finished", async () => {
    vi.useFakeTimers();
    try {
      await withVeilCheckTimeout(Promise.resolve(1), 1000);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads as the background message: nothing sent, trying again", () => {
    const e = veilBackgroundCheckError(new VeilCheckTimeoutError());
    expect(e.body).toMatch(/Nothing has been sent/);
    expect(e.body).toMatch(/try again shortly/);
    expect(e.detail).toMatch(/did not finish/i);
  });
});

describe("veilCheckStopError", () => {
  const foreground = {
    tone: "alarm" as const,
    title: "We couldn't check the bridge just now",
    body: "We could not read the bridge contract's settings just now, so nothing was sent.",
    steps: ["Wait a minute, then send again."],
    funds: "unmoved" as const,
    detail: "",
  };

  it("in the background, a failed read is 'couldn't check just now, we'll try again', not 'send again'", () => {
    const e = veilCheckStopError(true, new TypeError("Failed to fetch"), foreground);
    expect(e.title).toBe("We couldn't check this transfer just now");
    expect(e.body).toMatch(/We'll try again shortly/);
    expect(e.steps.join(" ")).not.toMatch(/send again/i);
    expect(e.detail).toBe("Failed to fetch");
  });

  it("after a press, keeps what the send-time check said", () => {
    expect(veilCheckStopError(false, new Error("x"), foreground)).toBe(foreground);
  });
});

describe("veilAmountProblem", () => {
  it("allows up to Veil's 1,000 USDC for one request and explains anything above", () => {
    expect(VEIL_MAX_SEND).toBe(1000n * 10_000_000n);
    expect(veilAmountProblem(VEIL_MAX_SEND)).toBeNull();
    expect(veilAmountProblem(null)).toBeNull();
    const msg = veilAmountProblem(VEIL_MAX_SEND + 1n);
    expect(msg).toMatch(/1,000 USDC/);
    expect(msg).toMatch(/Veil/);
    expect(msg).toMatch(/Freighter or LOBSTR/);
  });
});

describe("veilChecksStillValid", () => {
  const ready = { key: "a|b|5", at: NOW };
  it("lets the person open Veil on checks made moments ago for exactly this transfer", () => {
    expect(veilChecksStillValid(ready, "a|b|5", NOW + 1_000)).toBe(true);
    expect(VEIL_CHECKS_VALID_MS).toBeLessThanOrEqual(30_000);
  });
  it("asks for the checks again once they are old or the transfer changed", () => {
    expect(veilChecksStillValid(ready, "a|b|5", NOW + VEIL_CHECKS_VALID_MS + 1)).toBe(false);
    expect(veilChecksStillValid(ready, "a|b|6", NOW + 1_000)).toBe(false);
    expect(veilChecksStillValid(null, "a|b|5", NOW)).toBe(false);
  });
});

describe("veilCheckDelay", () => {
  const base = { active: true, key: "k1", now: NOW, ready: null, failed: null, running: false };

  it("does not check at all unless Veil is connected, the form holds a transfer and the tab is in view", () => {
    expect(veilCheckDelay({ ...base, active: false })).toBeNull();
  });

  it("does not start a second check while one is running", () => {
    expect(veilCheckDelay({ ...base, running: true })).toBeNull();
  });

  it("checks shortly after the transfer settles, so typing does not set off a check per keystroke", () => {
    expect(veilCheckDelay(base)).toBe(VEIL_CHECK_DEBOUNCE_MS);
    expect(VEIL_CHECK_DEBOUNCE_MS).toBeGreaterThanOrEqual(500);
  });

  it("refreshes fresh checks before they expire", () => {
    expect(VEIL_CHECK_REFRESH_MS).toBeLessThan(VEIL_CHECKS_VALID_MS);
    const ready = { key: "k1", at: NOW };
    expect(veilCheckDelay({ ...base, ready })).toBe(VEIL_CHECK_REFRESH_MS);
    expect(veilCheckDelay({ ...base, ready, now: NOW + 5_000 })).toBe(
      VEIL_CHECK_REFRESH_MS - 5_000,
    );
    expect(veilCheckDelay({ ...base, ready, now: NOW + VEIL_CHECK_REFRESH_MS + 1 })).toBe(0);
  });

  it("treats checks for another transfer as none", () => {
    expect(veilCheckDelay({ ...base, ready: { key: "old", at: NOW } })).toBe(
      VEIL_CHECK_DEBOUNCE_MS,
    );
  });

  it("waits a refresh period before retrying checks that stopped this same transfer", () => {
    const failed = { key: "k1", at: NOW };
    expect(veilCheckDelay({ ...base, failed })).toBe(VEIL_CHECK_REFRESH_MS);
    expect(veilCheckDelay({ ...base, failed: { key: "old", at: NOW } })).toBe(
      VEIL_CHECK_DEBOUNCE_MS,
    );
  });
});

describe("veilButtonState", () => {
  const ok = { typedAmount: 50_000_000n, sendAmount: 50_000_000n };
  it("lets the person send only while checks for exactly this transfer are fresh", () => {
    const ready = { key: "k1", at: NOW };
    expect(veilButtonState({ ...ok, ready, key: "k1", now: NOW + 1_000 })).toBe("send");
    expect(veilButtonState({ ...ok, ready, key: "k2", now: NOW + 1_000 })).toBe("checking");
    expect(veilButtonState({ ...ok, ready, key: "k1", now: NOW + VEIL_CHECKS_VALID_MS + 1 })).toBe(
      "checking",
    );
    expect(veilButtonState({ ...ok, ready: null, key: "k1", now: NOW })).toBe("checking");
  });

  it("never offers to send an amount other than the one typed", () => {
    const ready = { key: "k1", at: NOW };
    const at = { ready, key: "k1", now: NOW };
    expect(
      veilButtonState({ ...at, typedAmount: 1_000_000_000n, sendAmount: 2_000_000_000n }),
    ).toBe("checking");
    expect(veilButtonState({ ...at, typedAmount: null, sendAmount: 50_000_000n })).toBe("checking");
    expect(veilButtonState({ ...at, typedAmount: 50_000_000n, sendAmount: null })).toBe("checking");
  });

  it("never offers to send more than Veil takes in one request", () => {
    const over = VEIL_MAX_SEND + 1n;
    expect(
      veilButtonState({
        ready: { key: "k1", at: NOW },
        key: "k1",
        now: NOW,
        typedAmount: over,
        sendAmount: over,
      }),
    ).toBe("blocked");
  });
});

describe("veilCheckDelay when nobody is using the page", () => {
  const base = {
    active: true,
    key: "k1",
    now: NOW,
    ready: { key: "k1", at: NOW },
    failed: null,
    running: false,
  };
  it("keeps refreshing while the person was active in the last few minutes", () => {
    expect(veilCheckDelay({ ...base, lastActivityAt: NOW - 60_000 })).toBe(VEIL_CHECK_REFRESH_MS);
  });
  it("stops refreshing after a few minutes with no input, until the next interaction", () => {
    expect(VEIL_CHECK_IDLE_MS).toBeGreaterThanOrEqual(60_000);
    expect(VEIL_CHECK_IDLE_MS).toBeLessThanOrEqual(5 * 60_000);
    expect(veilCheckDelay({ ...base, lastActivityAt: NOW - VEIL_CHECK_IDLE_MS })).toBeNull();
    // The next interaction starts it again.
    expect(veilCheckDelay({ ...base, ready: null, lastActivityAt: NOW })).toBe(
      VEIL_CHECK_DEBOUNCE_MS,
    );
  });
});

describe("veilBackgroundCheckError", () => {
  it("says nothing was sent, whatever went wrong, since nobody pressed anything", () => {
    for (const err of [
      new TypeError("Failed to fetch"),
      new Error("Network Error"),
      new DOMException("The operation timed out.", "TimeoutError"),
      "weird",
    ]) {
      const e = veilBackgroundCheckError(err);
      expect(e.funds).toBe("unmoved");
      expect(e.body).toMatch(/Nothing has been sent/);
      expect(e.body).toMatch(/try again shortly/);
      expect(`${e.title} ${e.body}`).not.toMatch(/went out|go through|may have/i);
      // The body adds to the title instead of repeating it.
      expect(e.body.startsWith(e.title)).toBe(false);
    }
  });
});

describe("submitBridgeWithVeil before Veil is asked", () => {
  it("refuses more than Veil takes in one request, reading the amount actually sent", async () => {
    const { s } = session(OK);
    await expect(
      submitBridgeWithVeil(s, server, { ...PARAMS, amount: VEIL_MAX_SEND + 1n }, NOW),
    ).rejects.toBeInstanceOf(VeilNotAskedError);
    expect(s.send).not.toHaveBeenCalled();
  });

  it("does not wait for ever on a latest-ledger read that never answers", async () => {
    vi.useFakeTimers();
    try {
      const { s } = session(OK);
      const hung = { getLatestLedger: vi.fn(() => new Promise<{ sequence: number }>(() => {})) };
      const seen = submitBridgeWithVeil(s, hung, PARAMS, NOW).catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(VEIL_CHECK_TIMEOUT_MS);
      const err = await seen;
      expect(err).toBeInstanceOf(VeilNotAskedError);
      expect(veilSendError(err).funds).toBe("unmoved");
      expect(s.send).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("marks a failure to read the latest ledger as nothing sent, in people words", async () => {
    const { s } = session(OK);
    const down = {
      getLatestLedger: vi.fn(async () => Promise.reject(new Error("socket hang up"))),
    };
    const err = await submitBridgeWithVeil(s, down, PARAMS, NOW).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(VeilNotAskedError);
    expect(s.send).not.toHaveBeenCalled();
    const shown = veilSendError(err);
    expect(shown.funds).toBe("unmoved");
    expect(shown.body).toMatch(/nothing was sent/i);
    expect(shown.body).not.toMatch(/socket hang up/);
  });
});

describe("when checks pause for idleness", () => {
  const base = {
    active: true,
    running: false,
    key: "k1",
    now: NOW,
    ready: null,
    failed: null,
    lastActivityAt: NOW - VEIL_CHECK_IDLE_MS,
  };
  const amounts = { typedAmount: 50_000_000n, sendAmount: 50_000_000n };

  it("knows the checks are paused only because nobody has touched the page", () => {
    expect(veilChecksPausedForIdle(base)).toBe(true);
    expect(veilChecksPausedForIdle({ ...base, lastActivityAt: NOW })).toBe(false);
    expect(veilChecksPausedForIdle({ ...base, running: true })).toBe(false);
    expect(veilChecksPausedForIdle({ ...base, active: false })).toBe(false);
  });

  it("offers a refresh instead of claiming to check while nothing runs", () => {
    expect(veilButtonState({ ...amounts, ready: null, key: "k1", now: NOW, paused: true })).toBe(
      "refresh",
    );
    expect(veilButtonState({ ...amounts, ready: null, key: "k1", now: NOW, paused: false })).toBe(
      "checking",
    );
  });

  it("still sends at once on checks that are fresh, and still blocks above the cap", () => {
    const ready = { key: "k1", at: NOW };
    expect(veilButtonState({ ...amounts, ready, key: "k1", now: NOW, paused: true })).toBe("send");
    const over = VEIL_MAX_SEND + 1n;
    expect(
      veilButtonState({
        ready: null,
        key: "k1",
        now: NOW,
        paused: true,
        typedAmount: over,
        sendAmount: over,
      }),
    ).toBe("blocked");
  });
});

describe("spending from the Veil wallet's spending account", () => {
  const G = "GA5PWA6YK23FZPHI2T7UDVNLLHH2K7WBJFUXYIWMXCNYE3EDQ3ETXRMN";
  const OTHER_G = "GDZZZBIIRHWT5G3URU3CG3I7TLPS42SRMGAUE3HOU6FZAIMPPPVQFMCY";
  const FROM_G = { ...PARAMS, user: G, wallet: WALLET };
  const REPLY = { ...OK, from: G };

  it("names the spending account as the sender and accepts Veil's answer signed by the wallet", async () => {
    const { s, sent } = session(REPLY);
    await expect(submitBridgeWithVeil(s, server, FROM_G, NOW)).resolves.toEqual({ txHash: HASH });
    const req = sent[0] as Extract<VeilRequest, { type: "invoke" }>;
    const struct = req.args[0] as { fields: Array<{ name: string; value: string }> };
    expect(struct.fields.find((f) => f.name === "user")?.value).toBe(G);
  });

  it.each([
    ["paid from another account", { ...REPLY, from: OTHER_G }],
    ["no paying account named", OK],
    ["another wallet", { ...REPLY, signer: WRAPPER }],
  ])("does not track an answer with %s", async (_name, reply) => {
    const { s } = session(reply);
    await expect(submitBridgeWithVeil(s, server, FROM_G, NOW)).rejects.toThrow(
      VeilAnswerMismatchError,
    );
  });

  it("holds the 1,000 USDC cap", async () => {
    const { s, sent } = session(REPLY);
    await expect(
      submitBridgeWithVeil(s, server, { ...FROM_G, amount: VEIL_MAX_SEND + 1n }, NOW),
    ).rejects.toThrow(VeilNotAskedError);
    expect(sent).toHaveLength(0);
  });

  const closed = new VeilConnectError("cancelled", "The Veil window was closed.");

  it("says how to fix a wrong spending address when Veil's window closes with nothing sent", () => {
    // Veil refuses a wrong G in its own window; closing it is all this page hears.
    const e = veilSendError(closed, "unmoved", { fromSpending: true });
    expect(e.body).toContain("spending account");
    expect(e.body).toContain("nothing was sent");
    expect(e.steps.join(" ")).toContain("approval from an address that is not your wallet");
    expect(e.steps.join(" ")).toMatch(/Receive/);
  });

  it("gives the same fix when the balance could not be read, still without claiming it is safe", () => {
    const e = veilSendError(closed, "unknown", { fromSpending: true });
    expect(e.funds).toBe("uncertain");
    expect(e.steps.join(" ")).toContain("approval from an address that is not your wallet");
  });

  it("does not blame the address when the balance went down", () => {
    const e = veilSendError(closed, "moved", { fromSpending: true });
    expect(e.steps.join(" ")).not.toContain("approval from an address");
  });

  it("leaves the wallet-balance messages as they were", () => {
    const e = veilSendError(closed, "unmoved");
    expect(e.body).toContain("Your USDC balance in Veil");
    expect(e.steps.join(" ")).not.toContain("approval from an address");
  });
});
