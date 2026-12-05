import { describe, expect, it, vi } from "vitest";
import { sharedRead } from "./shared-read";

const fast = { delayMs: 0, timeoutMs: 50 };

describe("a read shared by every page", () => {
  it("reads once for callers that ask together, and keeps the answer", async () => {
    const read = vi.fn(async () => "domains");
    const shared = sharedRead(read, fast);
    expect(await Promise.all([shared(), shared(), shared()])).toEqual(Array(3).fill("domains"));
    expect(await shared()).toBe("domains");
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("retries a read that fails or hangs", async () => {
    const read = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("429"))
      .mockImplementationOnce(() => new Promise(() => {}))
      .mockResolvedValue("domains");
    expect(await sharedRead(read, fast)()).toBe("domains");
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("falls back to the last success when a later read fails", async () => {
    const read = vi.fn<() => Promise<string>>().mockResolvedValueOnce("domains");
    read.mockRejectedValue(new Error("down"));
    const shared = sharedRead(read, { ...fast, freshMs: 0 });
    expect(await shared()).toBe("domains");
    expect(await shared()).toBe("domains");
  });

  it("gives null when it never succeeded", async () => {
    const read = vi.fn(async () => null);
    expect(await sharedRead(read, fast)()).toBeNull();
    expect(read).toHaveBeenCalledTimes(3);
  });
});
