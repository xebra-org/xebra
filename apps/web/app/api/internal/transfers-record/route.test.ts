import { beforeEach, describe, expect, it, vi } from "vitest";

const run = vi.fn();
vi.mock("../../../../scripts/lib/record-run.mjs", () => ({
  runRecord: (...a: unknown[]) => run(...a),
}));

const { POST } = await import("./route");
const { authorised, usableState } = await import("../../../../lib/server/record-run-guard");

const SECRET = "s3cret-value";
const call = (body: unknown, auth: string | null = `Bearer ${SECRET}`) =>
  POST(
    new Request("http://x/api/internal/transfers-record", {
      method: "POST",
      headers: auth ? { authorization: auth } : {},
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const record = {
  updatedAt: "2026-11-30T00:00:00Z",
  cursors: { arc: "5" },
  transfers: [{ id: "a" }],
};

describe("POST /api/internal/transfers-record", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("XEBRA_API_SECRET", SECRET);
    run.mockReset().mockResolvedValue({ ...record, updatedAt: "2026-11-30T01:00:00Z" });
  });

  it("refuses a run without the shared secret, and never reads a chain", async () => {
    expect((await call({ record }, null)).status).toBe(401);
    expect((await call({ record }, "Bearer wrong")).status).toBe(401);
    expect((await call({ record }, SECRET)).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses everything when the secret is not set", async () => {
    vi.stubEnv("XEBRA_API_SECRET", "");
    expect((await call({ record }, "Bearer ")).status).toBe(401);
    expect((await call({ record }, `Bearer ${SECRET}`)).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("continues from the record it is sent and answers with the new one", async () => {
    const res = await call({ record });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ updatedAt: "2026-11-30T01:00:00Z" });
    const arg = run.mock.calls[0]?.[0];
    expect(arg.state).toEqual(record);
    // The run is told to stop before the platform does, and gets the site's fee addresses.
    expect(arg.deadlineMs).toBeLessThan(300_000);
    expect(arg.fees).toHaveProperty("evm");
  });

  it("starts from nothing when sent no record (a first run)", async () => {
    expect((await call({ record: null })).status).toBe(200);
    expect(run.mock.calls[0]?.[0].state).toEqual({ cursors: {}, transfers: [] });
  });

  it("rejects a body that is not JSON or not a record, before reading a chain", async () => {
    expect((await call("{nope")).status).toBe(400);
    expect((await call({ record: { transfers: "no" } })).status).toBe(400);
    expect((await call({ record: 7 })).status).toBe(400);
    expect((await call({ record: { transfers: [], cursors: 3 } })).status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });
});

describe("authorised / usableState", () => {
  it("compares the secret exactly", () => {
    expect(authorised("Bearer abc", "abc")).toBe(true);
    expect(authorised("Bearer abcd", "abc")).toBe(false);
    expect(authorised("abc", "abc")).toBe(false);
    expect(authorised(null, "abc")).toBe(false);
    expect(authorised("Bearer abc", undefined)).toBe(false);
  });
  it("accepts a record with or without cursors, and nothing else", () => {
    expect(usableState({ transfers: [] })).not.toBeNull();
    expect(usableState(undefined)).toEqual({ cursors: {}, transfers: [] });
    expect(usableState("x")).toBeNull();
    expect(usableState({ cursors: null, transfers: [] })).toBeNull();
  });
});
