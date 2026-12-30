import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as fns from "../../../convex/savedReceivers";
import type { ReceiverStore } from "../../../lib/server/receiver-store";

const receiverStore = vi.hoisted(() => vi.fn());
vi.mock("../../../lib/server/receiver-store", () => ({ receiverStore }));
const { GET, PUT, DELETE } = await import("./route");

type Doc = Record<string, unknown> & { _id: string };
let table: Doc[];
let hits: number;

/** The real Convex functions over an in-memory table. */
const ctx = {
  db: {
    query: () => ({
      withIndex: (_: string, by: (q: { eq: (f: string, v: string) => string }) => string) => {
        const idHash = by({ eq: (_f, v) => v });
        return { unique: async () => table.find((d) => d.idHash === idHash) ?? null };
      },
    }),
    insert: async (_: string, doc: object) => void table.push({ _id: `${table.length}`, ...doc }),
    patch: async (id: string, fields: object) =>
      void Object.assign(table.find((d) => d._id === id) as Doc, fields),
    delete: async (id: string) => {
      table = table.filter((d) => d._id !== id);
    },
  },
};
const run = (fn: unknown, args: object) =>
  (fn as { _handler: (c: unknown, a: object) => Promise<never> })._handler(ctx, {
    secret: "s3cret",
    ...args,
  });
const store: ReceiverStore = {
  get: (idHash) => run(fns.get, { idHash }),
  put: (idHash, blob, base) => run(fns.put, { idHash, blob, base }),
  remove: (idHash) => run(fns.remove, { idHash }),
  hit: async () => ++hits,
};

const ID = "a".repeat(64);
const req = (method: string, body?: unknown, id = ID) =>
  new Request("https://xebra.exchange/api/saved-receivers", {
    method,
    headers: { authorization: `Bearer ${id}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

beforeEach(() => {
  vi.stubEnv("XEBRA_API_SECRET", "s3cret");
  table = [];
  hits = 0;
  receiverStore.mockReturnValue(store);
});
afterEach(() => vi.unstubAllEnvs());

describe("/api/saved-receivers", () => {
  it("saves, reads and deletes one wallet's list, storing only a hash of its id", async () => {
    expect(await (await GET(req("GET"))).json()).toEqual({ row: null });
    const saved = await PUT(req("PUT", { blob: "AAAA", base: null }));
    expect(saved.status).toBe(200);
    expect(await (await GET(req("GET"))).json()).toMatchObject({ row: { blob: "AAAA", rev: 1 } });
    expect(table[0]?.idHash).toBe(createHash("sha256").update(ID).digest("hex"));
    expect(JSON.stringify(table)).not.toContain(ID);
    expect(await (await GET(req("GET", undefined, "b".repeat(64)))).json()).toEqual({ row: null });
    await DELETE(req("DELETE"));
    expect(table).toEqual([]);
  });

  it("answers 409 with the current list when it changed since it was read", async () => {
    const first = (await (await PUT(req("PUT", { blob: "AAAA", base: null }))).json()) as {
      row: { rev: number; born: number };
    };
    const base = { rev: first.row.rev, born: first.row.born };
    expect((await PUT(req("PUT", { blob: "BBBB", base }))).status).toBe(200);
    const late = await PUT(req("PUT", { blob: "CCCC", base }));
    expect(late.status).toBe(409);
    expect(await late.json()).toMatchObject({ row: { blob: "BBBB", rev: 2 } });
    expect((await PUT(req("PUT", { blob: "CCCC", base: null }))).status).toBe(409);
  });

  it("does not bring back a deleted list", async () => {
    const res = await PUT(req("PUT", { blob: "AAAA", base: { rev: 3, born: 5 } }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ row: null });
    expect(table).toEqual([]);
  });

  it("refuses a missing id, a bad body and a list that is too long", async () => {
    expect((await GET(req("GET", undefined, "short"))).status).toBe(401);
    expect((await PUT(req("PUT", { blob: "<script>", base: null }))).status).toBe(400);
    expect((await PUT(req("PUT", { blob: "AAAA" }))).status).toBe(400);
    expect((await PUT(req("PUT", { blob: "A".repeat(40_000), base: null }))).status).toBe(413);
    expect(table).toEqual([]);
  });

  it("limits requests, and says so when there is no database or it fails", async () => {
    hits = 60;
    expect((await GET(req("GET"))).status).toBe(429);
    receiverStore.mockReturnValue(null);
    expect((await GET(req("GET"))).status).toBe(503);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    receiverStore.mockReturnValue({ ...store, hit: () => Promise.reject(new Error("down")) });
    expect((await GET(req("GET"))).status).toBe(503);
  });

  it("is closed to anyone without the server's secret", async () => {
    await expect(run(fns.get, { secret: "wrong", idHash: "x" })).rejects.toThrow("not authorised");
  });
});
