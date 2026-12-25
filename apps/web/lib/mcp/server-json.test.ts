import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../../server.json";

/** The MCP registry refuses a longer one (server.schema.json, ServerDetail.description). */
const DESCRIPTION_MAX = 100;

describe("server.json", () => {
  it("fits the MCP registry's limits", () => {
    expect(manifest.description.length).toBeGreaterThan(0);
    expect(manifest.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(manifest.title.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(manifest.name).toMatch(/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
  });

  it("proves the domain with one Ed25519 public key, and nothing else", () => {
    const proof = readFileSync(
      new URL("../../public/.well-known/mcp-registry-auth", import.meta.url),
      "utf8",
    );
    const key = /^v=MCPv1; k=ed25519; p=([A-Za-z0-9+/]{43}=)\n$/.exec(proof)?.[1];
    expect(Buffer.from(key ?? "", "base64")).toHaveLength(32);
  });
});
