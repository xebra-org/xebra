import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
vi.mock("convex/browser", () => ({
  ConvexHttpClient: class {
    query = (...a: unknown[]) => query(...a);
  },
}));

const { readRecordJson } = await import("./transfers-store");

const json = (body: unknown, status = 200) => Response.json(body, { status });
const GITHUB = "raw.githubusercontent.com";

describe("reading the transfers record", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    query.mockReset();
    vi.stubEnv("CONVEX_URL", "https://x.convex.cloud");
  });

  it("reads the file Convex points at", async () => {
    query.mockResolvedValue({ url: "https://files.convex/abc" });
    const fetcher = vi.fn(async (u: unknown) =>
      String(u).includes("files.convex") ? json({ from: "convex" }) : json({ from: "github" }),
    );
    expect(await readRecordJson(fetcher as unknown as typeof fetch)).toEqual({ from: "convex" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("falls back to GitHub's copy before Convex has run, and when Convex fails", async () => {
    const fetcher = vi.fn(async (_url: unknown) => json({ from: "github" }));
    query.mockResolvedValue(null);
    expect(await readRecordJson(fetcher as unknown as typeof fetch)).toEqual({ from: "github" });
    expect(String(fetcher.mock.calls[0]?.[0])).toContain(GITHUB);

    query.mockRejectedValue(new Error("down"));
    expect(await readRecordJson(fetcher as unknown as typeof fetch)).toEqual({ from: "github" });
  });

  it("falls back when Convex's file is gone", async () => {
    query.mockResolvedValue({ url: "https://files.convex/gone" });
    const fetcher = vi.fn(async (u: unknown) =>
      String(u).includes("files.convex") ? json({}, 404) : json({ from: "github" }),
    );
    expect(await readRecordJson(fetcher as unknown as typeof fetch)).toEqual({ from: "github" });
  });

  it("uses GitHub's copy when Convex is not configured, and returns null when nothing answers", async () => {
    vi.stubEnv("CONVEX_URL", "");
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "");
    const github = vi.fn(async () => json({ from: "github" }));
    expect(await readRecordJson(github as unknown as typeof fetch)).toEqual({ from: "github" });
    expect(query).not.toHaveBeenCalled();
    const down = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await readRecordJson(down as unknown as typeof fetch)).toBeNull();
  });
});
