import { describe, expect, it } from "vitest";
import { shortHash } from "./send-ui";

describe("DonePass helpers", () => {
  it("shortens long transaction hashes to 6…4 characters", () => {
    expect(shortHash("0x1234567890abcdef1234567890abcdef")).toBe("0x1234…cdef");
    expect(shortHash("short")).toBe("short");
  });
});
