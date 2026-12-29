import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BACKUP_RPC_URLS,
  PREFER_BACKUP_MS,
  forgetPreferredRpc,
  rpcOrder,
  stellarRpc,
} from "./stellar-rpc";

const PRIMARY = "https://primary.example";
const [FIRST, SECOND] = BACKUP_RPC_URLS as [string, string];

type Reply = "down" | { data: unknown };
let replies: Record<string, Reply>;
let calls: Array<{ url: string; method: string; timeout: unknown }>;

const post = vi.hoisted(() => vi.fn());
vi.mock("@stellar/stellar-sdk", async (load) => {
  const actual = await load<typeof import("@stellar/stellar-sdk")>();
  class Server extends actual.rpc.Server {
    constructor(url: string) {
      super(url);
      // The transport answers from `replies` instead of the network.
      this.httpClient.post = post as never;
    }
  }
  return { ...actual, rpc: { ...actual.rpc, Server } };
});

const client = () => stellarRpc(PRIMARY);
const tx = { toXDR: () => "AAAA" } as never;
const healthy = { data: { result: { status: "healthy" } } };
const urls = () => calls.map((c) => c.url);

beforeEach(() => {
  forgetPreferredRpc();
  replies = {};
  calls = [];
  post.mockImplementation(
    async (url: string, body: { method: string }, config?: { timeout?: number }) => {
      calls.push({ url, method: body.method, timeout: config?.timeout });
      const reply = replies[url] ?? "down";
      if (reply === "down") throw new Error(`no answer from ${url}`);
      return reply;
    },
  );
});
afterEach(() => vi.useRealTimers());

describe("stellarRpc", () => {
  it("asks only the configured server while it answers", async () => {
    replies = { [PRIMARY]: healthy, [FIRST]: healthy };
    await client().getHealth();
    expect(urls()).toEqual([PRIMARY]);
  });

  it("asks the next server when one does not answer, then keeps using it", async () => {
    replies = { [SECOND]: healthy };
    await client().getHealth();
    expect(urls()).toEqual([PRIMARY, FIRST, SECOND]);
    calls = [];
    // A different client on the same page: no second wait for the dead server.
    await client().getHealth();
    expect(urls()).toEqual([SECOND]);
  });

  it("goes back to the configured server after a while", async () => {
    vi.useFakeTimers();
    replies = { [FIRST]: healthy };
    await client().getHealth();
    expect(rpcOrder(PRIMARY)[0]).toBe(FIRST);
    vi.advanceTimersByTime(PREFER_BACKUP_MS + 1);
    expect(rpcOrder(PRIMARY)[0]).toBe(PRIMARY);
  });

  it("throws the failure when no server answers", async () => {
    await expect(client().getHealth()).rejects.toThrow("no answer from");
    expect(calls).toHaveLength(3);
  });

  it("takes an RPC error as an answer", async () => {
    replies = {
      [PRIMARY]: { data: { error: { code: -32602, message: "bad" } } },
      [FIRST]: healthy,
    };
    await expect(client().getHealth()).rejects.toMatchObject({ code: -32602 });
    expect(urls()).toEqual([PRIMARY]);
  });

  it("never sends a transaction twice", async () => {
    replies = { [PRIMARY]: healthy, [FIRST]: healthy };
    const server = client();
    await server.getHealth();
    replies = { [FIRST]: healthy };
    calls = [];
    await expect(server.sendTransaction(tx)).rejects.toThrow(`no answer from ${PRIMARY}`);
    expect(calls).toEqual([{ url: PRIMARY, method: "sendTransaction", timeout: 20_000 }]);
  });

  it("sends through the server the reads found", async () => {
    replies = { [FIRST]: healthy };
    const server = client();
    await server.getHealth();
    calls = [];
    await server.sendTransaction(tx).catch(() => undefined);
    expect(calls).toEqual([{ url: FIRST, method: "sendTransaction", timeout: 20_000 }]);
  });

  it("finds a working server before a send that no read came before", async () => {
    replies = { [FIRST]: healthy };
    await client()
      .sendTransaction(tx)
      .catch(() => undefined);
    expect(calls.map((c) => [c.url, c.method])).toEqual([
      [PRIMARY, "getHealth"],
      [FIRST, "getHealth"],
      [FIRST, "sendTransaction"],
    ]);
  });

  it("does not list a backup twice when it is the configured server", () => {
    expect(rpcOrder(`${FIRST}/`)).toEqual([`${FIRST}/`, SECOND]);
  });
});
